'use client'

import { useEffect, useState, FormEvent } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { useAuth } from '@/lib/b2b/AuthContext'
import { apiClient } from '@/lib/b2b/api'
import { TransferOrganizationModal } from '@/components/b2b/TransferOrganizationModal'
import { Save, User, Mail, Loader2, Shield, CheckCircle2 } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { SpecialistProfileSection } from '@/components/b2b/settings/SpecialistProfileSection'

// ─── Main Settings Page ───────────────────────────────────────────────────────

export default function SettingsPage() {
  const router = useRouter()
  const t = useTranslations('b2b.pages.settings')
  const { profile, isLoading, refreshProfile } = useAuth()
  const [name, setName] = useState(profile?.name ?? '')
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  const [transferOrg, setTransferOrg] = useState<{ orgId: string; orgName: string } | null>(null)
  const tTransfer = useTranslations('b2b.pages.transferOrg')

  useEffect(() => {
    if (profile?.name) setName(profile.name)
  }, [profile?.name])

  useEffect(() => {
    if (!isLoading && !profile) router.push('/b2b/login')
  }, [isLoading, profile, router])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSuccess(false)
    try {
      await apiClient.createProfile(name)
      await refreshProfile()
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : t('updateError'))
    } finally {
      setSaving(false)
    }
  }

  const specialistOrg = profile?.organizations?.find((o) => o.role === 'specialist')

  if (isLoading) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4" />
          <div className="h-64 bg-gray-200 rounded" />
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-900">{t('title')}</h2>
        <p className="text-gray-600 mt-2">{t('subtitle')}</p>
      </div>

      <div className="max-w-2xl space-y-6">
        {/* ── Account ── */}
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            {success && (
              <div className="flex items-center gap-2 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-sm">
                <CheckCircle2 className="w-4 h-4" />
                {t('profileUpdated')}
              </div>
            )}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                {t('emailAddress')}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="email"
                  id="email"
                  value={profile?.email || ''}
                  disabled
                  className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-xl bg-gray-50 text-gray-500 cursor-not-allowed"
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">{t('emailCannotChange')}</p>
            </div>

            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
                {t('fullName')}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <User className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  placeholder={t('fullNamePlaceholder')}
                />
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-200">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-6 py-3 bg-primary-600 text-white rounded-2xl min-h-[44px] shadow-md shadow-primary-600/20 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{t('saving')}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-5 h-5" />
                    <span>{t('saveChanges')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* ── Organizations ── */}
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">{t('organizations')}</h3>
          {profile && profile.organizations.length > 0 ? (
            <div className="space-y-3">
              {profile.organizations.map((org) => (
                <div
                  key={org.orgId}
                  className="flex flex-col gap-3 p-4 border border-gray-200 rounded-xl sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-gray-900">{org.orgName}</p>
                    <p className="text-sm text-gray-500">
                      {t('role')}: {org.role === 'admin' ? t('administrator') : t('specialist')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {org.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setTransferOrg({ orgId: org.orgId, orgName: org.orgName })}
                        className="px-3 py-1 text-xs font-medium rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
                      >
                        {tTransfer('button')}
                      </button>
                    )}
                    <span
                      className={`px-3 py-1 text-xs font-semibold rounded-full ${
                        org.role === 'admin'
                          ? 'bg-primary-100 text-primary-800'
                          : 'bg-blue-50 text-blue-700 border border-blue-100'
                      }`}
                    >
                      {org.role === 'admin' ? t('administrator') : t('specialist')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">{t('notInOrg')}</p>
          )}
        </div>

        {/* ── Specialist marketplace profile ── */}
        {specialistOrg && profile?.uid && (
          <SpecialistProfileSection
            uid={profile.uid}
            defaultName={profile.name ?? ''}
            linkedOrgId={specialistOrg.orgId}
            linkedOrgName={specialistOrg.orgName}
          />
        )}

        {/* ── Privacy ── */}
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Конфиденциальность</h3>
          <p className="text-sm text-gray-500 mb-4">
            Управление согласиями и просмотр правовых документов
          </p>
          <Link
            href="/b2b/settings/privacy"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-50 text-primary-700 text-sm font-medium hover:bg-primary-100 transition-colors"
          >
            <Shield className="w-4 h-4" />
            Настройки конфиденциальности
          </Link>
        </div>
      </div>

      {transferOrg && (
        <TransferOrganizationModal
          orgId={transferOrg.orgId}
          orgName={transferOrg.orgName}
          onClose={() => setTransferOrg(null)}
        />
      )}
    </div>
  )
}
