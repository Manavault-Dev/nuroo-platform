import { useState } from 'react'
import { clsx } from 'clsx'
import { AlertCircle, Check, Upload } from 'lucide-react'
import { useTranslations } from 'next-intl'

const MAX_BYTES = 5 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Picks the photo or logo. It is sent when the step is saved, once there is somewhere for it. */
export function PhotoField({
  file,
  onChange,
  logo,
}: {
  file: File | null
  onChange: (file: File | null) => void
  logo: boolean
}) {
  const t = useTranslations('b2b.onboarding')
  const [problem, setProblem] = useState<'photoTooBig' | 'photoWrongType' | null>(null)

  const pick = (picked: File | undefined) => {
    if (!picked) return
    const next = !TYPES.includes(picked.type)
      ? 'photoWrongType'
      : picked.size > MAX_BYTES
        ? 'photoTooBig'
        : null
    setProblem(next)
    onChange(next ? null : picked)
  }

  const Icon = problem ? AlertCircle : file ? Check : Upload

  return (
    <label
      className={clsx(
        'flex cursor-pointer items-center gap-4 rounded-3xl border bg-white p-4 focus-within:ring-2 focus-within:ring-[#35695b]',
        problem ? 'border-[#c4453a]' : file ? 'border-[#35695b]' : 'border-dashed border-[#cfcfc8]'
      )}
    >
      <input
        type="file"
        accept={TYPES.join(',')}
        className="sr-only"
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <span
        className={clsx(
          'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
          problem ? 'bg-[#fdf0ee] text-[#b23a30]' : file ? 'bg-[#e4efeb]' : 'bg-[#ecede9]'
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1" role={problem ? 'alert' : undefined}>
        <span className="block text-sm font-semibold">
          {problem ? t('photoFailed') : file ? t('photoReady') : t(logo ? 'addLogo' : 'addPhoto')}
        </span>
        <span className="block truncate text-xs text-[#7c8581]">
          {problem
            ? t(problem)
            : file
              ? `${file.name}, ${(file.size / 1024 / 1024).toFixed(1)} MB`
              : t('photoRules')}
        </span>
      </span>
      {(file || problem) && (
        <span className="text-sm font-semibold text-[#35695b]">{t('replace')}</span>
      )}
    </label>
  )
}
