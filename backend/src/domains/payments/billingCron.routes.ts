import crypto from 'crypto'
import type { FastifyPluginAsync } from 'fastify'
import * as Sentry from '@sentry/node'
import { config } from '../../config/index.js'
import { getFirestore } from '../../infrastructure/database/firebase.js'
import { runDailyBilling } from './billingDaily.js'
import { releaseAllExpiredHolds } from '../booking/bookingPayment.service.js'
import { sendDueBookingReminders } from '../booking/bookingReminders.service.js'

/** Compares secrets without leaking, through timing, how much of one was right. */
function sameSecret(given: string | undefined, expected: string): boolean {
  if (!given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/**
 * The daily billing run, called by the scheduler (see .github/workflows/billing-daily.yml).
 * Authenticated with CRON_SECRET instead of Firebase. The secret travels in the
 * `x-cron-secret` header, so it does not end up in request logs the way a URL parameter
 * does; the `secret` query parameter is accepted too, like the trial-notification job.
 *
 * `?dryRun=1` counts what would be done and changes nothing.
 */
export const billingCronRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post<{ Querystring: { secret?: string; dryRun?: string } }>(
    '/internal/cron/billing-daily',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      schema: {
        tags: ['System'],
        summary: 'Daily billing run: mark overdue invoices and send payment reminders',
        security: [],
      },
    },
    async (request, reply) => {
      const expected = config.CRON_SECRET
      if (!expected) {
        fastify.log.error('CRON_SECRET is not set — rejecting billing-daily cron call')
        return reply.code(503).send({ error: 'Cron endpoint not configured' })
      }
      const given = (request.headers['x-cron-secret'] as string | undefined) ?? request.query.secret
      if (!sameSecret(given, expected)) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }

      const dryRun = request.query.dryRun === '1' || request.query.dryRun === 'true'
      const result = await runDailyBilling(getFirestore(), { dryRun })
      if (result.errors > 0) {
        Sentry.captureMessage('billing_daily_run_had_errors', {
          level: 'warning',
          extra: { ...result },
        })
      }
      fastify.log.info({ event: 'billing_daily_run', ...result })
      return { ok: true, ...result }
    }
  )

  // Every ten minutes: the reminders before a visit (see bookingReminders.service).
  fastify.post<{ Querystring: { secret?: string; dryRun?: string } }>(
    '/internal/cron/booking-reminders',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['System'],
        summary: 'Send the reminders due 24 hours and 1 hour before a confirmed booking',
        security: [],
      },
    },
    async (request, reply) => {
      const expected = config.CRON_SECRET
      if (!expected) {
        fastify.log.error('CRON_SECRET is not set — rejecting booking-reminders cron call')
        return reply.code(503).send({ error: 'Cron endpoint not configured' })
      }
      const given = (request.headers['x-cron-secret'] as string | undefined) ?? request.query.secret
      if (!sameSecret(given, expected)) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }
      const dryRun = request.query.dryRun === '1' || request.query.dryRun === 'true'
      const result = await sendDueBookingReminders(getFirestore(), { dryRun })
      if (result.errors > 0) {
        Sentry.captureMessage('booking_reminders_run_had_errors', {
          level: 'warning',
          extra: { ...result },
        })
      }
      fastify.log.info({ event: 'booking_reminders_run', ...result, dryRun })
      return { ok: true, ...result, dryRun }
    }
  )

  // The hourly check of held bookings: one whose day for paying ran out goes back to the schedule.
  fastify.post<{ Querystring: { secret?: string; dryRun?: string } }>(
    '/internal/cron/booking-holds',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['System'],
        summary: 'Release bookings that were not paid for within 24 hours',
        security: [],
      },
    },
    async (request, reply) => {
      const expected = config.CRON_SECRET
      if (!expected) {
        fastify.log.error('CRON_SECRET is not set — rejecting booking-holds cron call')
        return reply.code(503).send({ error: 'Cron endpoint not configured' })
      }
      const given = (request.headers['x-cron-secret'] as string | undefined) ?? request.query.secret
      if (!sameSecret(given, expected)) {
        return reply.code(401).send({ error: 'Unauthorized' })
      }
      const dryRun = request.query.dryRun === '1' || request.query.dryRun === 'true'
      const result = await releaseAllExpiredHolds(getFirestore(), { dryRun })
      fastify.log.info({ event: 'booking_holds_run', ...result, dryRun })
      return { ok: true, ...result, dryRun }
    }
  )
}
