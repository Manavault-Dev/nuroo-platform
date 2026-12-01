'use client'

import { useTranslations } from 'next-intl'
import { CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { BookingPayment, isSafeHttpUrl } from '@/components/marketplace/org/orgPageModel'

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between text-sm">
      <dt className="text-gray-500 dark:text-gray-400 flex-shrink-0">{label}</dt>
      <dd className="text-gray-900 dark:text-white font-medium text-right ml-4">{value}</dd>
    </div>
  )
}

export function SuccessPanel({
  locale,
  t,
  payment,
}: {
  locale: string
  t: ReturnType<typeof useTranslations<'marketplace.orgPage'>>
  payment: BookingPayment | null
}) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-3xl border border-gray-100 dark:border-gray-800 p-10 text-center">
      <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto mb-4" />
      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{t('bookSuccess')}</h3>
      {payment && isSafeHttpUrl(payment.paymentUrl) && (
        <div className="mx-auto mb-6 max-w-sm rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left dark:border-amber-900 dark:bg-amber-950/30">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
            {t('payTitle')}
          </p>
          <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
            {t('payDesc', {
              time: new Date(payment.dueAt).toLocaleString(locale, {
                day: 'numeric',
                month: 'long',
                hour: '2-digit',
                minute: '2-digit',
              }),
            })}
          </p>
          <a
            href={payment.paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block rounded-2xl bg-primary-600 px-5 py-2.5 shadow-md shadow-primary-600/20 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            {t('payButton', { amount: payment.amount, currency: payment.currency })}
          </a>
        </div>
      )}
      <p className="text-gray-500 text-sm mb-6">{t('loginRequired')}</p>
      <Link
        href={`/${locale}/marketplace`}
        className="inline-block px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl shadow-md shadow-primary-600/20 text-sm font-semibold transition-colors"
      >
        {t('back')}
      </Link>
    </div>
  )
}
