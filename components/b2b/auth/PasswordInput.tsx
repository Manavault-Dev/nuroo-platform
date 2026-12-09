'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Eye, EyeOff, Lock } from 'lucide-react'

interface PasswordInputProps {
  id: string
  value: string
  onChange: (value: string) => void
  /** `current-password` on sign-in, `new-password` where one is chosen */
  autoComplete: 'current-password' | 'new-password'
  name?: string
  required?: boolean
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
}: PasswordInputProps) {
  const t = useTranslations('b2b.common')
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
        <Lock className="h-5 w-5 text-gray-400" />
      </div>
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
        className="block w-full pl-10 pr-12 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
        placeholder="••••••••"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t('hidePassword') : t('showPassword')}
        aria-pressed={visible}
        aria-controls={id}
        title={visible ? t('hidePassword') : t('showPassword')}
        className="absolute inset-y-0 right-0 flex items-center justify-center w-12 rounded-r-lg text-gray-400 hover:text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </div>
  )
}
