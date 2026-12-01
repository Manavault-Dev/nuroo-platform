'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { apiClient, type ChildIntakeForm } from '@/lib/b2b/api'
import { IntakeEditor } from '@/components/b2b/IntakeEditor'
import { IntakeHistoryModal } from '@/components/b2b/IntakeHistoryModal'
import {
  User,
  FileText,
  Users,
  TrendingUp,
  Award,
  ClipboardList,
  Baby,
  Heart,
  Stethoscope,
  School,
  ChevronDown,
  ChevronUp,
  Pencil,
  History,
} from 'lucide-react'
import { formatValue, relationshipLabel } from '@/components/b2b/child/childFormat'

// ── Tab: Intake ───────────────────────────────────────────────────────────────

export function IntakeSection({
  title,
  icon,
  children,
  defaultOpen = true,
}: {
  title: string
  icon: React.ReactNode
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center text-teal-600">
            {icon}
          </div>
          <span className="text-sm font-semibold text-gray-900">{title}</span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-gray-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-400" />
        )}
      </button>
      {open && <div className="px-6 pb-6 pt-2 space-y-3">{children}</div>}
    </div>
  )
}

export function IntakeRow({
  label,
  value,
  t,
  multi,
}: {
  label: string
  value?: string | boolean | string[] | number | null
  t: ReturnType<typeof useTranslations>
  multi?: boolean
}) {
  if (
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  ) {
    return (
      <div className="flex gap-3 py-1.5 border-b border-gray-50 last:border-0">
        <span className="text-xs text-gray-400 min-w-[180px] flex-shrink-0">{label}</span>
        <span className="text-xs text-gray-300 italic">—</span>
      </div>
    )
  }
  const display = formatValue(value, t)
  if (!display) return null

  return (
    <div
      className={`flex gap-3 py-1.5 border-b border-gray-50 last:border-0 ${multi ? 'flex-col' : ''}`}
    >
      <span className="text-xs text-gray-500 min-w-[180px] flex-shrink-0">{label}</span>
      <span className="text-xs font-medium text-gray-900 break-words">{display}</span>
    </div>
  )
}

export function IntakeTab({ orgId, childId }: { orgId: string; childId: string }) {
  const t = useTranslations('b2b.pages.childDetail')
  const locale = useLocale()
  const [intake, setIntake] = useState<ChildIntakeForm | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const te = useTranslations('b2b.pages.childDetail.intakeEditor')
  const dateLocale = locale === 'ru' ? 'ru-RU' : locale === 'ky' ? 'ky-KG' : 'en-US'

  useEffect(() => {
    apiClient
      .getChildIntake(orgId, childId)
      .then((data) => setIntake(data))
      .catch(() => {
        /* ignore */
      })
      .finally(() => setLoading(false))
  }, [orgId, childId])

  if (loading)
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )

  const editor = editing ? (
    <IntakeEditor
      orgId={orgId}
      childId={childId}
      initial={intake}
      onClose={() => setEditing(false)}
      onSaved={setIntake}
    />
  ) : null

  if (!intake)
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <div className="w-16 h-16 bg-teal-50 rounded-2xl flex items-center justify-center mx-auto mb-5">
          <ClipboardList className="w-8 h-8 text-teal-500" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">{t('intake.emptyTitle')}</h3>
        <p className="text-sm text-gray-500 leading-relaxed max-w-sm mx-auto">
          {t('intake.emptyDescriptionFull')}
        </p>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-primary-600 px-5 text-sm font-semibold text-white shadow-md shadow-primary-600/20 transition-all hover:-translate-y-0.5 hover:bg-primary-700"
        >
          <Pencil className="w-4 h-4" />
          {te('fillForParent')}
        </button>
        <p className="mt-3 text-xs text-gray-400 max-w-sm mx-auto">{te('fillForParentHint')}</p>
        {editor}
      </div>
    )

  const filledBy = relationshipLabel(intake.filledBy, t, intake.filledByOther)

  return (
    <div className="max-w-3xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-base font-semibold text-gray-900">{t('intake.childIntake')}</h2>
          {intake.updatedAt && (
            <p className="text-xs text-gray-400 mt-0.5">
              {t('intake.updatedAt', {
                date: new Date(intake.updatedAt).toLocaleDateString(dateLocale, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }),
              })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {intake.filledAt ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700 bg-green-50 border border-green-100 px-3 py-1 rounded-full">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full inline-block" />
              {t('intake.completed')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-100 px-3 py-1 rounded-full">
              <span className="w-1.5 h-1.5 bg-amber-400 rounded-full inline-block" />
              {te('notCompleted')}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-3xl border border-gray-100 bg-white shadow-sm px-3 text-xs font-semibold text-gray-600 hover:bg-gray-50"
          >
            <History className="w-3.5 h-3.5" />
            {te('history')}
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-primary-600 px-3.5 text-xs font-semibold text-white hover:bg-primary-700"
          >
            <Pencil className="w-3.5 h-3.5" />
            {te('edit')}
          </button>
        </div>
      </div>
      {intake.lastEditedByRole && intake.lastEditedByRole !== 'parent' && (
        <p className="-mt-2 rounded-xl bg-primary-50/70 px-3.5 py-2 text-xs text-primary-800">
          {te('editedByStaff', {
            who: intake.lastEditedByRole === 'org_admin' ? te('roleAdmin') : te('roleSpecialist'),
            source: intake.infoSource ? te(`sources.${intake.infoSource}`) : '—',
          })}
          {intake.sourceNote ? ` · «${intake.sourceNote}»` : ''}
        </p>
      )}
      {editor}
      {showHistory && (
        <IntakeHistoryModal orgId={orgId} childId={childId} onClose={() => setShowHistory(false)} />
      )}

      {/* 1. General info */}
      <IntakeSection title={t('intake.generalInfo')} icon={<User className="w-4 h-4" />}>
        <IntakeRow label={t('intake.childFullName')} value={intake.childFullName} t={t} />
        <IntakeRow label={t('intake.dateOfBirth')} value={intake.dateOfBirth} t={t} />
        <IntakeRow label={t('intake.ageText')} value={intake.ageText} t={t} />
        <IntakeRow label={t('intake.homeAddress')} value={intake.homeAddress} t={t} />
        <IntakeRow label={t('intake.contactPhone')} value={intake.contactPhone} t={t} />
        <IntakeRow label={t('intake.filledBy')} value={filledBy} t={t} />
      </IntakeSection>

      {/* 2. Complaints */}
      <IntakeSection
        title={t('intake.complaints')}
        icon={<FileText className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow label={t('intake.mainConcerns')} value={intake.mainConcerns} t={t} multi />
        <IntakeRow label={t('intake.firstNoticedAt')} value={intake.firstNoticedAt} t={t} />
        <IntakeRow
          label={t('intake.previousSpecialists')}
          value={intake.previousSpecialists}
          t={t}
        />
        {intake.previousSpecialistsOther && (
          <IntakeRow
            label={t('intake.previousSpecialistsOther')}
            value={intake.previousSpecialistsOther}
            t={t}
          />
        )}
      </IntakeSection>

      {/* 3. Pregnancy */}
      <IntakeSection
        title={t('intake.pregnancy')}
        icon={<Heart className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow
          label={t('intake.motherAgeAtPregnancy')}
          value={intake.motherAgeAtPregnancy}
          t={t}
        />
        <IntakeRow label={t('intake.pregnancyNumber')} value={intake.pregnancyNumber} t={t} />
        <IntakeRow label={t('intake.complications')} value={intake.pregnancyComplications} t={t} />
        <IntakeRow label={t('intake.pregnancyFactors')} value={intake.pregnancyFactors} t={t} />
        {intake.pregnancyFactorsOther && (
          <IntakeRow label={t('intake.otherFactors')} value={intake.pregnancyFactorsOther} t={t} />
        )}
        <IntakeRow
          label={t('intake.hospitalizations')}
          value={intake.pregnancyHospitalizations}
          t={t}
        />
        <IntakeRow label={t('intake.gestationWeeks')} value={intake.gestationWeeks} t={t} />
      </IntakeSection>

      {/* 4. Birth */}
      <IntakeSection
        title={t('intake.birth')}
        icon={<Baby className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow label={t('intake.birthTypes')} value={intake.birthTypes} t={t} />
        <IntakeRow label={t('intake.complications')} value={intake.birthComplications} t={t} />
        <IntakeRow label={t('intake.birthFactors')} value={intake.birthFactors} t={t} />
        {intake.birthFactorsOther && (
          <IntakeRow label={t('intake.otherFactors')} value={intake.birthFactorsOther} t={t} />
        )}
        <IntakeRow label={t('intake.weightAtBirth')} value={intake.weightAtBirth} t={t} />
        <IntakeRow label={t('intake.heightAtBirth')} value={intake.heightAtBirth} t={t} />
        <IntakeRow label={t('intake.apgarScore')} value={intake.apgarScore} t={t} />
        <IntakeRow label={t('intake.criedImmediately')} value={intake.criedImmediately} t={t} />
        <IntakeRow
          label={t('intake.neededResuscitation')}
          value={intake.neededResuscitation}
          t={t}
        />
        <IntakeRow label={t('intake.inIncubator')} value={intake.inIncubator} t={t} />
        <IntakeRow label={t('intake.daysInHospital')} value={intake.daysInHospital} t={t} />
      </IntakeSection>

      {/* 5. Early development */}
      <IntakeSection
        title={t('intake.earlyDevelopment')}
        icon={<TrendingUp className="w-4 h-4" />}
        defaultOpen={false}
      >
        <p className="text-xs font-semibold text-gray-600 mb-2 mt-1">
          {t('intake.motorDevelopment')}
        </p>
        <IntakeRow label={t('intake.heldHeadAt')} value={intake.heldHeadAt} t={t} />
        <IntakeRow label={t('intake.rolledOverAt')} value={intake.rolledOverAt} t={t} />
        <IntakeRow label={t('intake.satAt')} value={intake.satAt} t={t} />
        <IntakeRow label={t('intake.crawledAt')} value={intake.crawledAt} t={t} />
        <IntakeRow label={t('intake.stoodAt')} value={intake.stoodAt} t={t} />
        <IntakeRow label={t('intake.walkedAt')} value={intake.walkedAt} t={t} />
        <IntakeRow label={t('intake.toneIssues')} value={intake.toneIssues} t={t} />
        <IntakeRow label={t('intake.neurologistBefore3')} value={intake.neurologistBefore3} t={t} />

        <p className="text-xs font-semibold text-gray-600 mb-2 mt-4">
          {t('intake.speechDevelopment')}
        </p>
        <IntakeRow label={t('intake.cooingAt')} value={intake.cooingAt} t={t} />
        <IntakeRow label={t('intake.babblingAt')} value={intake.babblingAt} t={t} />
        <IntakeRow label={t('intake.firstWordsAt')} value={intake.firstWordsAt} t={t} />
        <IntakeRow label={t('intake.phraseSpeechAt')} value={intake.phraseSpeechAt} t={t} />
        <IntakeRow label={t('intake.speechRegression')} value={intake.speechRegression} t={t} />
        <IntakeRow label={t('intake.understandsSpeech')} value={intake.understandsSpeech} t={t} />
        <IntakeRow label={t('intake.usesGestures')} value={intake.usesGestures} t={t} />
        <IntakeRow label={t('intake.hasEcholalia')} value={intake.hasEcholalia} t={t} />
        <IntakeRow label={t('intake.speechFeatures')} value={intake.speechFeatures} t={t} />

        <p className="text-xs font-semibold text-gray-600 mb-2 mt-4">
          {t('intake.socialDevelopment')}
        </p>
        <IntakeRow label={t('intake.eyeContact')} value={intake.eyeContact} t={t} />
        <IntakeRow label={t('intake.respondsToName')} value={intake.respondsToName} t={t} />
        <IntakeRow label={t('intake.likedCommunication')} value={intake.likedCommunication} t={t} />
        <IntakeRow label={t('intake.playedRoleGames')} value={intake.playedRoleGames} t={t} />
        <IntakeRow label={t('intake.behaviorFeatures')} value={intake.behaviorFeatures} t={t} />
        {intake.behaviorFeaturesOther && (
          <IntakeRow
            label={t('intake.behaviorFeaturesOther')}
            value={intake.behaviorFeaturesOther}
            t={t}
          />
        )}
      </IntakeSection>

      {/* 6. Health */}
      <IntakeSection
        title={t('intake.health')}
        icon={<Stethoscope className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow label={t('intake.healthConditions')} value={intake.healthConditions} t={t} />
        {intake.healthConditionsOther && (
          <IntakeRow label={t('intake.other')} value={intake.healthConditionsOther} t={t} />
        )}
        <IntakeRow
          label={t('intake.hospitalizations')}
          value={intake.hospitalizations}
          t={t}
          multi
        />
        <IntakeRow
          label={t('intake.longTermMedications')}
          value={intake.longTermMedications}
          t={t}
          multi
        />
      </IntakeSection>

      {/* 7. Nutrition & sleep */}
      <IntakeSection
        title={t('intake.nutritionSleep')}
        icon={<Heart className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow label={t('intake.breastfed')} value={intake.breastfed} t={t} />
        {intake.breastfed && (
          <IntakeRow label={t('intake.breastfedUntil')} value={intake.breastfedUntil} t={t} />
        )}
        <IntakeRow
          label={t('intake.feedingDifficulties')}
          value={intake.feedingDifficulties}
          t={t}
        />
        <IntakeRow label={t('intake.selectiveEating')} value={intake.selectiveEating} t={t} />
        <IntakeRow label={t('intake.sleepDisorders')} value={intake.sleepDisorders} t={t} />
        {intake.sleepDisorders && (
          <IntakeRow
            label={t('intake.sleepDisordersDescription')}
            value={intake.sleepDisordersDescription}
            t={t}
            multi
          />
        )}
      </IntakeSection>

      {/* 8. Family history */}
      <IntakeSection
        title={t('intake.familyHistory')}
        icon={<Users className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow label={t('intake.familyConditions')} value={intake.familyConditions} t={t} />
        {intake.familyConditionsOther && (
          <IntakeRow label={t('intake.other')} value={intake.familyConditionsOther} t={t} />
        )}
        <IntakeRow
          label={t('intake.familyConditionsWho')}
          value={intake.familyConditionsWho}
          t={t}
          multi
        />
      </IntakeSection>

      {/* 9. Institutions */}
      <IntakeSection
        title={t('intake.institutions')}
        icon={<School className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow
          label={t('intake.attendedInstitutions')}
          value={intake.attendedInstitutions}
          t={t}
        />
        <IntakeRow
          label={t('intake.adaptationDescription')}
          value={intake.adaptationDescription}
          t={t}
          multi
        />
        <IntakeRow
          label={t('intake.groupDifficulties')}
          value={intake.groupDifficulties}
          t={t}
          multi
        />
      </IntakeSection>

      {/* 10. Self-care */}
      <IntakeSection
        title={t('intake.selfCare')}
        icon={<Award className="w-4 h-4" />}
        defaultOpen={false}
      >
        <IntakeRow label={t('intake.selfCareSkills')} value={intake.selfCareSkills} t={t} />
      </IntakeSection>

      {/* 11. Additional */}
      {intake.additionalInfo && (
        <IntakeSection
          title={t('intake.additionalInfo')}
          icon={<FileText className="w-4 h-4" />}
          defaultOpen={false}
        >
          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
            {intake.additionalInfo}
          </p>
        </IntakeSection>
      )}
    </div>
  )
}
