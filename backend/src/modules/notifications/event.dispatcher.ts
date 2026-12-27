import { dispatch as pushDispatch } from './notification.service.js'
import { getEmailProvider } from '../email/resend.provider.js'
import { getWhatsAppNotificationProvider } from '../whatsapp/whatsappNotification.provider.js'
import {
  bookingRequestedTemplate,
  staffNewBookingTemplate,
  bookingConfirmedTemplate,
  bookingCancelledTemplate,
  bookingReminderTemplate,
  cohortEnrollmentTemplate,
  reportReadyTemplate,
  paymentSucceededTemplate,
  welcomeTemplate,
} from '../email/email.templates.js'

export type {
  BookingRequestedEvent,
  BookingNewEvent,
  BookingConfirmedEvent,
  BookingCancelledEvent,
  BookingReminderEvent,
  CohortEnrollmentConfirmedEvent,
  ReportReadyEvent,
  PaymentSucceededEvent,
  WelcomeEvent,
  DomainEvent,
} from './event.types.js'
import type {
  DomainEvent,
  BookingRequestedEvent,
  BookingNewEvent,
  BookingConfirmedEvent,
  BookingCancelledEvent,
  BookingReminderEvent,
  CohortEnrollmentConfirmedEvent,
  ReportReadyEvent,
  PaymentSucceededEvent,
  WelcomeEvent,
} from './event.types.js'

/** 2099-12-05 → 05.12 */
const shortDate = (date: string) => date.split('-').reverse().slice(0, 2).join('.')

// a push cannot be a link: it says the visit is online, the email and the app open it
const online = (meetingUrl?: string | null) => (meetingUrl ? ' · онлайн' : '')

class EventDispatcher {
  // Fire-and-forget: errors are logged, never thrown to caller
  dispatch(event: DomainEvent): void {
    console.log(`[EventDispatcher] Dispatching ${event.type}`)
    this._handle(event).catch((err) => {
      console.error(`[EventDispatcher] Failed to dispatch ${event.type}:`, err)
    })
  }

  // For scheduled jobs: their answer must wait, or Cloud Run may freeze the work half done
  async deliver(event: DomainEvent): Promise<void> {
    await this._handle(event)
  }

  private async _handle(event: DomainEvent): Promise<void> {
    switch (event.type) {
      case 'booking_requested':
        await this._bookingRequested(event)
        break
      case 'booking_new':
        await this._bookingNew(event)
        break
      case 'booking_confirmed':
        await this._bookingConfirmed(event)
        break
      case 'booking_cancelled':
        await this._bookingCancelled(event)
        break
      case 'booking_reminder_24h':
      case 'booking_reminder_1h':
        await this._bookingReminder(event)
        break
      case 'cohort_enrollment_confirmed':
        await this._cohortEnrollmentConfirmed(event)
        break
      case 'report_ready':
        await this._reportReady(event)
        break
      case 'payment_succeeded':
        await this._paymentSucceeded(event)
        break
      case 'welcome':
        await this._welcome(event)
        break
    }
  }

  private async _bookingRequested(e: BookingRequestedEvent): Promise<void> {
    await Promise.allSettled([
      pushDispatch({
        userId: e.parentId,
        orgId: e.orgId,
        role: 'parent',
        type: 'booking_requested',
        category: 'reminders',
        title: 'Заявка отправлена',
        body: `${e.specialistName} · ${shortDate(e.date)} ${e.startTime}. Ждите подтверждения`,
        metadata: { orgId: e.orgId, deepLink: `/bookings/${e.bookingId}` },
        channel: 'both',
        dedupKey: `booking_requested:${e.bookingId}`,
      }),
      e.parentEmail
        ? this._sendEmail(async () => {
            const { subject, html } = bookingRequestedTemplate(e)
            await getEmailProvider().send({ to: e.parentEmail!, subject, html })
          })
        : Promise.resolve(),
      e.parentPhone
        ? this._sendWhatsApp(async () => {
            await getWhatsAppNotificationProvider().sendBookingUpdate(e.parentPhone!, {
              parentName: e.parentName,
              specialistName: e.specialistName,
              date: e.date,
              time: e.startTime,
              statusText: 'ожидает подтверждения',
            })
          })
        : Promise.resolve(),
    ])
  }

  private async _bookingNew(e: BookingNewEvent): Promise<void> {
    await Promise.allSettled(
      e.recipients.flatMap(({ userId, email, canDecide }) => [
        pushDispatch({
          userId,
          orgId: e.orgId,
          role: 'specialist',
          type: 'booking_new',
          category: 'organizationUpdates',
          title: 'Новая запись',
          body: `${e.parentName} · ${shortDate(e.date)} ${e.startTime}${canDecide ? '. Подтвердите запись' : ''}`,
          metadata: { orgId: e.orgId, deepLink: `/b2b/bookings?orgId=${e.orgId}` },
          channel: 'both',
          dedupKey: `booking_new:${e.bookingId}`,
        }),
        email
          ? this._sendEmail(async () => {
              const { subject, html } = staffNewBookingTemplate({ ...e, canDecide })
              await getEmailProvider().send({ to: email, subject, html })
            })
          : Promise.resolve(),
      ])
    )
  }

  private async _bookingConfirmed(e: BookingConfirmedEvent): Promise<void> {
    const dedupKey = `booking_confirmed:${e.bookingId}`
    await Promise.allSettled([
      pushDispatch({
        userId: e.parentId,
        orgId: e.orgId,
        role: 'parent',
        type: 'booking_confirmed',
        category: 'reminders',
        title: 'Запись подтверждена ✅',
        body: `${e.specialistName} · ${shortDate(e.date)} ${e.startTime}${online(e.meetingUrl)}`,
        metadata: { orgId: e.orgId, deepLink: `/bookings/${e.bookingId}` },
        channel: 'both',
        dedupKey,
      }),
      e.parentEmail
        ? this._sendEmail(async () => {
            const { subject, html } = bookingConfirmedTemplate({
              parentName: e.parentName,
              specialistName: e.specialistName,
              serviceName: e.serviceName,
              date: e.date,
              startTime: e.startTime,
              endTime: e.endTime,
              orgName: e.orgName,
              bookingId: e.bookingId,
              meetingUrl: e.meetingUrl,
            })
            await getEmailProvider().send({ to: e.parentEmail!, subject, html })
          })
        : Promise.resolve(),
      e.parentPhone
        ? this._sendWhatsApp(async () => {
            await getWhatsAppNotificationProvider().sendBookingUpdate(e.parentPhone!, {
              parentName: e.parentName,
              specialistName: e.specialistName,
              date: e.date,
              time: e.startTime,
              statusText: 'подтверждена',
            })
          })
        : Promise.resolve(),
    ])
  }

  private async _bookingCancelled(e: BookingCancelledEvent): Promise<void> {
    await Promise.allSettled([
      pushDispatch({
        userId: e.parentId,
        orgId: e.orgId,
        role: 'parent',
        type: 'booking_cancelled',
        category: 'reminders',
        title: 'Запись отменена',
        body: `${e.specialistName} · ${shortDate(e.date)} ${e.startTime}${e.reason ? ` · ${e.reason}` : ''}`,
        metadata: { orgId: e.orgId, deepLink: `/bookings/${e.bookingId}` },
        channel: 'both',
        dedupKey: `booking_cancelled:${e.bookingId}`,
      }),
      e.parentEmail
        ? this._sendEmail(async () => {
            const { subject, html } = bookingCancelledTemplate({
              parentName: e.parentName,
              specialistName: e.specialistName,
              date: e.date,
              startTime: e.startTime,
              reason: e.reason,
            })
            await getEmailProvider().send({ to: e.parentEmail!, subject, html })
          })
        : Promise.resolve(),
      e.parentPhone
        ? this._sendWhatsApp(async () => {
            await getWhatsAppNotificationProvider().sendBookingUpdate(e.parentPhone!, {
              parentName: e.parentName,
              specialistName: e.specialistName,
              date: e.date,
              time: e.startTime,
              statusText: 'отменена',
            })
          })
        : Promise.resolve(),
    ])
  }

  private async _bookingReminder(e: BookingReminderEvent): Promise<void> {
    const hoursUntil = e.type === 'booking_reminder_1h' ? 1 : 24
    const label = hoursUntil === 1 ? 'через 1 час' : 'завтра'
    // the time is part of the key: a visit moved to another slot is reminded about again
    const dedupKey = `${e.type}:${e.bookingId}:${e.date}T${e.startTime}`
    await Promise.allSettled([
      pushDispatch({
        userId: e.parentId,
        orgId: e.orgId,
        role: 'parent',
        type: e.type,
        category: 'reminders',
        title: `Занятие ${label} ⏰`,
        body: `${e.specialistName} · ${shortDate(e.date)} ${e.startTime}${online(e.meetingUrl)}`,
        metadata: { orgId: e.orgId, deepLink: `/bookings/${e.bookingId}` },
        channel: 'both',
        dedupKey,
      }),
      this._sendEmail(async () => {
        if (!e.parentEmail) return
        const { subject, html } = bookingReminderTemplate({
          parentName: e.parentName,
          specialistName: e.specialistName,
          date: e.date,
          startTime: e.startTime,
          endTime: e.endTime,
          hoursUntil,
          meetingUrl: e.meetingUrl,
          orgName: e.orgName,
        })
        await getEmailProvider().send({ to: e.parentEmail!, subject, html })
      }),
    ])
  }

  private async _cohortEnrollmentConfirmed(e: CohortEnrollmentConfirmedEvent): Promise<void> {
    const dedupKey = `cohort_enrollment:${e.cohortId}:${e.parentId}`
    await Promise.allSettled([
      pushDispatch({
        userId: e.parentId,
        orgId: e.orgId,
        role: 'parent',
        type: 'cohort_enrollment_confirmed',
        category: 'reminders',
        title: 'Вы записаны в группу 🎉',
        body: e.cohortTitle,
        metadata: { orgId: e.orgId, deepLink: `/marketplace/${e.orgId}/courses/${e.cohortId}` },
        channel: 'both',
        dedupKey,
      }),
      this._sendEmail(async () => {
        const { subject, html } = cohortEnrollmentTemplate({
          parentName: e.parentName,
          cohortTitle: e.cohortTitle,
          specialistName: e.specialistName,
          orgName: e.orgName,
          startDate: e.startDate,
          cohortId: e.cohortId,
          orgId: e.orgId,
          meetingUrl: e.meetingUrl,
        })
        await getEmailProvider().send({ to: e.parentEmail, subject, html })
      }),
    ])
  }

  private async _reportReady(e: ReportReadyEvent): Promise<void> {
    const dedupKey = `report_ready:${e.childId}:${new Date().toISOString().slice(0, 10)}`
    await Promise.allSettled([
      pushDispatch({
        userId: e.parentId,
        orgId: e.orgId,
        role: 'parent',
        type: 'report_ready',
        category: 'progressUpdates',
        title: `Отчёт о прогрессе ${e.childName} 📊`,
        body: `${e.specialistName} добавил новый отчёт`,
        metadata: { orgId: e.orgId, childId: e.childId, deepLink: `/children/${e.childId}` },
        channel: 'both',
        dedupKey,
      }),
      this._sendEmail(async () => {
        const { subject, html } = reportReadyTemplate({
          parentName: e.parentName,
          childName: e.childName,
          specialistName: e.specialistName,
          orgName: e.orgName,
          orgId: e.orgId,
          childId: e.childId,
        })
        await getEmailProvider().send({ to: e.parentEmail, subject, html })
      }),
    ])
  }

  private async _paymentSucceeded(e: PaymentSucceededEvent): Promise<void> {
    await Promise.allSettled([
      pushDispatch({
        userId: e.adminId,
        orgId: e.orgId,
        role: 'admin',
        type: 'payment_succeeded',
        category: 'billingUpdates',
        title: 'Оплата прошла ✅',
        body: `${e.planName} · ${e.amountKgs.toLocaleString('ru-RU')} KGS`,
        metadata: { orgId: e.orgId, deepLink: '/b2b/billing' },
        channel: 'both',
        dedupKey: `payment_succeeded:${e.orgId}:${e.periodEnd}`,
      }),
      this._sendEmail(async () => {
        const { subject, html } = paymentSucceededTemplate({
          orgAdminName: e.adminName,
          planName: e.planName,
          amountKgs: e.amountKgs,
          periodEnd: e.periodEnd,
          orgId: e.orgId,
        })
        await getEmailProvider().send({ to: e.adminEmail, subject, html })
      }),
    ])
  }

  private async _welcome(e: WelcomeEvent): Promise<void> {
    await this._sendEmail(async () => {
      const { subject, html } = welcomeTemplate({ name: e.name })
      await getEmailProvider().send({ to: e.email, subject, html })
    })
  }

  // Errors are logged but don't propagate — a failed email never breaks the response
  private async _sendEmail(fn: () => Promise<void>): Promise<void> {
    try {
      await fn()
    } catch (err) {
      console.error('[EventDispatcher] Email send failed:', err)
    }
  }

  private async _sendWhatsApp(fn: () => Promise<void>): Promise<void> {
    try {
      await fn()
    } catch (err) {
      // Expected until WHATSAPP_BOOKING_TEMPLATE_* env vars + Meta template
      // are set up — never let this block push/email delivery.
      console.error('[EventDispatcher] WhatsApp send failed:', err)
    }
  }
}

export const eventDispatcher = new EventDispatcher()
