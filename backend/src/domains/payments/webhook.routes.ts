import crypto from 'crypto'
import admin from 'firebase-admin'
import type { FastifyPluginAsync } from 'fastify'
import * as Sentry from '@sentry/node'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { config } from '../../config/index.js'
import { InvoiceNotFoundError, updateInvoiceStatus } from './invoice.service.js'
import { recordPaymentIncident } from './paymentIncidents.js'
import type { PaymentStatus } from './providers/PaymentProvider.interface.js'
import {
  grantCourseEntitlement,
  createEnrollmentFromEntitlement,
  publicCoursePayload,
} from '../../domains/courses/courseAccess.service.js'
import type { CourseDoc } from '../../domains/courses/courses.types.js'

const webhookOkResponseSchema = {
  type: 'object',
  required: ['ok'],
  properties: {
    ok: { type: 'boolean' },
    skipped: { type: 'string' },
    idempotent: { type: 'boolean' },
  },
} as const

const webhookErrorResponseSchema = {
  type: 'object',
  required: ['error', 'code'],
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

export const webhookRoutes: FastifyPluginAsync = async (fastify) => {
  // The signature is made over the exact bytes the provider sent. Re-serializing the parsed
  // body can differ (key order, spaces, escapes) and would reject genuine payments, so keep
  // the original bytes next to the parsed object. This scope only has the webhook route.
  fastify.addContentTypeParser('application/json', { parseAs: 'buffer' }, (request, body, done) => {
    ;(request as unknown as { rawBody?: Buffer }).rawBody = body as Buffer
    try {
      done(null, body.length === 0 ? {} : JSON.parse((body as Buffer).toString('utf8')))
    } catch {
      done(
        Object.assign(new Error('Invalid JSON payload'), {
          statusCode: 400,
          code: 'INVALID_PAYLOAD',
        }),
        undefined
      )
    }
  })

  // POST /webhooks/finik — NO Firebase auth, called by Finik servers (whitelisted
  // in src/index.ts via `urlPath.startsWith('/webhooks/')`); authenticity is
  // verified by HMAC signature below rather than a Firebase bearer token. The
  // body shape is external/untyped (Finik's payload), so no `body` schema is
  // declared here to avoid rejecting a currently-valid webhook payload.
  fastify.post(
    '/webhooks/finik',
    {
      schema: {
        tags: ['Payments'],
        summary: 'Finik payment provider webhook (signature-verified, no Firebase auth)',
        response: {
          200: webhookOkResponseSchema,
          400: webhookErrorResponseSchema,
          500: webhookErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const rawBody = (request as unknown as { rawBody?: Buffer }).rawBody
      const bodyStr = rawBody
        ? rawBody.toString('utf8')
        : typeof request.body === 'string'
          ? request.body
          : JSON.stringify(request.body)

      const headers = request.headers as Record<string, string>
      const receivedSig = headers['x-signature'] || headers['x-webhook-signature'] || ''
      const secret = config.FINIK_WEBHOOK_SECRET || ''

      // Verify HMAC-SHA256 signature. A missing secret must fail closed (reject
      // the request) rather than skip verification — otherwise an environment
      // with FINIK_WEBHOOK_SECRET unset would accept unauthenticated payment
      // payloads from anyone.
      if (!secret) {
        fastify.log.error({ event: 'finik_webhook_secret_not_configured' })
        Sentry.captureMessage('finik_webhook_secret_not_configured', { level: 'error' })
        return reply
          .code(500)
          .send({ error: 'Webhook not configured', code: 'WEBHOOK_NOT_CONFIGURED' })
      }

      const expectedSig = crypto.createHmac('sha256', secret).update(bodyStr).digest('hex')
      let sigValid = false
      try {
        const receivedBuf = Buffer.from(receivedSig, 'hex')
        const expectedBuf = Buffer.from(expectedSig, 'hex')
        sigValid =
          receivedBuf.length === expectedBuf.length &&
          crypto.timingSafeEqual(receivedBuf, expectedBuf)
      } catch {
        sigValid = false
      }

      if (!sigValid) {
        fastify.log.warn({ event: 'finik_webhook_invalid_signature' })
        Sentry.captureMessage('finik_webhook_invalid_signature', {
          level: 'warning',
          extra: { ip: request.ip },
        })
        return reply
          .code(400)
          .send({ error: 'Invalid webhook signature', code: 'INVALID_SIGNATURE' })
      }

      let payload: Record<string, unknown>
      try {
        payload =
          typeof request.body === 'object' && request.body !== null
            ? (request.body as Record<string, unknown>)
            : JSON.parse(bodyStr)
      } catch {
        return reply.code(400).send({ error: 'Invalid JSON payload', code: 'INVALID_PAYLOAD' })
      }

      const rawRef = (payload.reference as string | undefined) || ''
      const rawPaymentId =
        (payload.PaymentId as string | undefined) || (payload.paymentId as string | undefined) || ''

      // Reference is encoded as `${orgId}__${invoiceId}` by FinikPaymentProvider
      let invoiceId = rawPaymentId
      let orgId = (payload.orgId as string | undefined) || ''
      if (rawRef.includes('__')) {
        const sep = rawRef.indexOf('__')
        orgId = rawRef.slice(0, sep)
        invoiceId = rawRef.slice(sep + 2)
      } else if (rawRef) {
        invoiceId = rawRef
      }

      const transactionId =
        (payload.transactionId as string | undefined) || rawPaymentId || invoiceId
      const rawStatus =
        (payload.status as string | undefined) || (payload.Status as string | undefined) || ''

      fastify.log.info({ event: 'finik_webhook_received', invoiceId, orgId })

      if (!invoiceId) {
        return reply.code(200).send({ ok: true, skipped: 'no invoiceId' })
      }

      const db = getFirestore()
      const status = mapStatus(rawStatus)
      const paidAt = status === 'paid' ? new Date() : undefined

      // One marker per payment AND status. A provider reports the same payment more than
      // once ("pending", then "paid"): keying on the payment alone made the first report
      // hide every later one, so a paid invoice could stay unpaid.
      const eventKey = `${transactionId}__${status}`.replace(/\//g, '_')
      const eventDocRef = db.doc(`finikWebhookEvents/${eventKey}`)
      if ((await eventDocRef.get()).exists) {
        return reply.code(200).send({ ok: true, idempotent: true })
      }

      // The marker is written only AFTER the payment is recorded. If recording fails we
      // answer with an error and write no marker: the provider delivers again, and the
      // second try is not mistaken for a duplicate. (Marking first and then swallowing the
      // error used to lose the payment for good.)
      let outcome: 'applied' | 'incident'
      try {
        if (rawRef.startsWith('course__')) {
          const parts = rawRef.split('__')
          if (parts.length === 4) {
            const [, courseOrgId, courseId, userId] = parts
            await handleCoursePayment(
              db,
              courseOrgId,
              courseId,
              userId,
              invoiceId,
              status,
              fastify.log
            )
          }
          outcome = 'applied'
        } else if (!orgId) {
          await recordPaymentIncident(db, {
            kind: 'unmatched_payment',
            provider: 'finik',
            transactionId,
            invoiceId,
            orgId: '',
            status,
          })
          outcome = 'incident'
        } else {
          try {
            await updateInvoiceStatus(db, orgId, invoiceId, status, paidAt, transactionId)
            outcome = 'applied'
          } catch (err) {
            if (!(err instanceof InvoiceNotFoundError)) throw err
            // Retrying cannot fix an invoice we do not have; a person has to.
            await recordPaymentIncident(db, {
              kind: 'invoice_not_found',
              provider: 'finik',
              transactionId,
              invoiceId,
              orgId,
              status,
            })
            outcome = 'incident'
          }
        }
      } catch (err) {
        fastify.log.error({
          event: 'finik_webhook_processing_failed',
          invoiceId,
          orgId,
          err: String(err),
        })
        Sentry.captureException(err, { extra: { invoiceId, orgId, transactionId, status } })
        return reply
          .code(500)
          .send({ error: 'Could not record the payment', code: 'PROCESSING_FAILED' })
      }

      await eventDocRef.set({
        transactionId,
        invoiceId,
        orgId,
        status,
        outcome,
        processedAt: admin.firestore.FieldValue.serverTimestamp(),
      })
      return reply.code(200).send({ ok: true })
    }
  )
}

async function handleCoursePayment(
  db: ReturnType<typeof getFirestore>,
  orgId: string,
  courseId: string,
  userId: string,
  paymentId: string,
  status: PaymentStatus,
  log: { info: (o: object) => void; warn: (o: object) => void }
) {
  const paymentRef = db.collection('coursePayments').doc(paymentId)
  await paymentRef.set(
    {
      status,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      ...(status === 'paid' ? { paidAt: admin.firestore.FieldValue.serverTimestamp() } : {}),
    },
    { merge: true }
  )

  if (status !== 'paid') return

  // Check not already enrolled (idempotent)
  const enrollSnap = await db
    .doc(`organizations/${orgId}/courses/${courseId}/enrollments/${userId}`)
    .get()
  if (enrollSnap.exists) {
    log.info({ event: 'course_payment_already_enrolled', orgId, courseId, userId })
    return
  }

  const courseSnap = await db.doc(`organizations/${orgId}/courses/${courseId}`).get()
  if (!courseSnap.exists) {
    log.warn({ event: 'course_payment_course_not_found', orgId, courseId })
    return
  }

  const paymentSnap = await paymentRef.get()
  const paymentData = paymentSnap.data() || {}

  const course = publicCoursePayload({
    id: courseSnap.id,
    ...courseSnap.data(),
  } as CourseDoc) as CourseDoc
  const entitlement = await grantCourseEntitlement(
    db,
    course,
    userId,
    'PURCHASE',
    paymentData.childId || undefined,
    paymentData.amount || course.price
  )
  await createEnrollmentFromEntitlement(db, course, entitlement)
  await courseSnap.ref.update({
    enrollmentCount: admin.firestore.FieldValue.increment(1),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  })
  log.info({ event: 'course_payment_enrollment_granted', orgId, courseId, userId })
}

function mapStatus(raw: string): PaymentStatus {
  const s = raw.toLowerCase()
  if (s === 'completed' || s === 'success' || s === 'paid') return 'paid'
  if (s === 'failed' || s === 'error' || s === 'declined') return 'failed'
  if (s === 'expired') return 'expired'
  if (s === 'canceled' || s === 'cancelled') return 'canceled'
  return 'pending'
}
