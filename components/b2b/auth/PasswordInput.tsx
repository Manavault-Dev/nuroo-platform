'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { clsx } from 'clsx'
import { Eye, EyeOff } from 'lucide-react'
import { inputClass } from './parts'

interface PasswordInputProps {
  id: string
  value: string
  onChange: (value: string) => void
  /** `current-password` on sign-in, `new-password` where one is chosen */
  autoComplete: 'current-password' | 'new-password'
  name?: string
  required?: boolean
  placeholder?: string
  invalid?: boolean
  describedBy?: string
}

/**
 * A password field with an eye button, so people can check what they typed
 * before signing in instead of guessing why the password is "wrong".
 */
export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  name = id,
  required = true,
  placeholder = '••••••••',
  invalid,
  describedBy,
}: PasswordInputProps) {
  const t = useTranslations('b2b.common')
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={clsx(inputClass(invalid), 'pr-12')}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t('hidePassword') : t('showPassword')}
        aria-pressed={visible}
        aria-controls={id}
        title={visible ? t('hidePassword') : t('showPassword')}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-[#7c8581] hover:text-[#0f1614] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35695b]"
      >
        {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </div>
  )
}
