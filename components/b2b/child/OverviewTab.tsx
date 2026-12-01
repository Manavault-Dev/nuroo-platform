'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  apiClient,
  type ChildDetail,
  type TimelineResponse,
  type ChildIntakeForm,
} from '@/lib/b2b/api'
import {
  Calendar,
  CheckCircle,
  Clock,
  User,
  FileText,
  Users,
  TrendingUp,
  Award,
  Target,
  ClipboardList,
  Baby,
  Stethoscope,
} from 'lucide-react'
import { relationshipLabel } from '@/components/b2b/child/childFormat'
import { InfoRow, OverviewCard } from '@/components/b2b/child/OverviewParts'

export function OverviewTab({
  orgId,
  childId,
  childDetail,
  timeline,
  formatDate,
  formatShortDate,
  getFeedbackIcon,
  t,
}: {
  orgId: string
  childId: string
  childDetail: ChildDetail
  timeline: TimelineResponse | null
  formatDate: (d: string) => string
  formatShortDate: (d: string) => string
  getFeedbackIcon: (m: 'good' | 'ok' | 'hard') => React.ReactNode
  t: ReturnType<typeof useTranslations>
}) {
  const [intake, setIntake] = useState<ChildIntakeForm | null>(null)
  const [intakeLoading, setIntakeLoading] = useState(true)

  useEffect(() => {
    apiClient
      .getChildIntake(orgId, childId)
      .then(setIntake)
      .catch(() => {
        /* ignore */
      })
      .finally(() => setIntakeLoading(false))
  }, [orgId, childId])

  const activeTimeline = timeline?.days.filter((d) => d.tasksAttempted > 0 || d.feedback) ?? []
  const completionRate = timeline?.days.length
    ? Math.round(
        (timeline.days.reduce((s, d) => s + d.tasksCompleted, 0) /
          Math.max(
            1,
            timeline.days.reduce((s, d) => s + d.tasksAttempted, 0)
          )) *
          100
      )
    : 0

  const filledByLabel = relationshipLabel(intake?.filledBy, t, intake?.filledByOther)

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      {/* ── Left column: intake + progress ── */}
      <div className="xl:col-span-2 space-y-5">
        {/* ── Progress stats ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-3xl border border-gray-100 bg-white shadow-sm p-4 text-center">
            <p className="text-2xl font-bold text-teal-600">{childDetail.completedTasksCount}</p>
            <p className="text-xs text-gray-400 mt-1">{t('tasksCompleted')}</p>
          </div>
          {childDetail.speechStepNumber && (
            <div className="rounded-3xl border border-gray-100 bg-white shadow-sm p-4 text-center">
              <p className="text-2xl font-bold text-violet-600">{childDetail.speechStepNumber}</p>
              <p className="text-xs text-gray-400 mt-1">{t('roadmapStep')}</p>
            </div>
          )}
          {completionRate > 0 && (
            <div className="rounded-3xl border border-gray-100 bg-white shadow-sm p-4 text-center">
              <p className="text-2xl font-bold text-green-600">{completionRate}%</p>
              <p className="text-xs text-gray-400 mt-1">{t('completion')}</p>
            </div>
          )}
          {childDetail.lastActiveDate && (
            <div className="rounded-3xl border border-gray-100 bg-white shadow-sm p-4 text-center">
              <p className="text-sm font-bold text-blue-600 mt-1">
                {formatShortDate(childDetail.lastActiveDate)}
              </p>
              <p className="text-xs text-gray-400 mt-1">{t('lastActive')}</p>
            </div>
          )}
        </div>

        {/* ── Intake: general info ── */}
        {intakeLoading ? (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 animate-pulse">
            <div className="h-4 bg-gray-100 rounded w-1/3 mb-3" />
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-3 bg-gray-50 rounded" />
              ))}
            </div>
          </div>
        ) : intake ? (
          <>
            {/* General info */}
            <OverviewCard
              icon={<User className="w-4 h-4" />}
              title={t('intake.generalInfo')}
              accent="teal"
            >
              <InfoRow label={t('intake.childFullName')} value={intake.childFullName} t={t} />
              <InfoRow label={t('intake.dateOfBirth')} value={intake.dateOfBirth} t={t} />
              <InfoRow label={t('intake.ageText')} value={intake.ageText} t={t} />
              <InfoRow label={t('intake.homeAddress')} value={intake.homeAddress} t={t} />
              <InfoRow label={t('intake.contactPhone')} value={intake.contactPhone} t={t} />
              <InfoRow label={t('intake.filledBy')} value={filledByLabel} t={t} />
              {intake.updatedAt && (
                <p className="text-xs text-gray-300 pt-2">
                  {t('intake.updatedAt', { date: formatShortDate(intake.updatedAt) })}
                </p>
              )}
            </OverviewCard>

            {/* Complaints */}
            {(intake.mainConcerns ||
              intake.firstNoticedAt ||
              (intake.previousSpecialists ?? []).length > 0) && (
              <OverviewCard
                icon={<FileText className="w-4 h-4" />}
                title={t('intake.complaints')}
                accent="rose"
              >
                <InfoRow label={t('intake.mainConcerns')} value={intake.mainConcerns} t={t} />
                <InfoRow label={t('intake.firstNoticedAt')} value={intake.firstNoticedAt} t={t} />
                <InfoRow
                  label={t('intake.previousSpecialists')}
                  value={intake.previousSpecialists}
                  t={t}
                />
                {intake.previousSpecialistsOther && (
                  <InfoRow
                    label={t('intake.other')}
                    value={intake.previousSpecialistsOther}
                    t={t}
                  />
                )}
              </OverviewCard>
            )}

            {/* Development */}
            {(intake.heldHeadAt || intake.walkedAt || intake.firstWordsAt || intake.cooingAt) && (
              <OverviewCard
                icon={<TrendingUp className="w-4 h-4" />}
                title={t('intake.earlyDevelopment')}
                accent="violet"
              >
                {(intake.heldHeadAt || intake.walkedAt) && (
                  <div className="mb-3">
                    <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">
                      {t('intake.motorDevelopment')}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6">
                      <InfoRow label={t('intake.heldHeadAt')} value={intake.heldHeadAt} t={t} />
                      <InfoRow label={t('intake.crawledAt')} value={intake.crawledAt} t={t} />
                      <InfoRow label={t('intake.satAt')} value={intake.satAt} t={t} />
                      <InfoRow label={t('intake.stoodAt')} value={intake.stoodAt} t={t} />
                      <InfoRow label={t('intake.walkedAt')} value={intake.walkedAt} t={t} />
                    </div>
                    <InfoRow label={t('intake.toneIssues')} value={intake.toneIssues} t={t} />
                    <InfoRow
                      label={t('intake.neurologistBefore3')}
                      value={intake.neurologistBefore3}
                      t={t}
                    />
                  </div>
                )}
                {(intake.firstWordsAt || intake.cooingAt || intake.phraseSpeechAt) && (
                  <div className="mb-3">
                    <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">
                      {t('intake.speechDevelopment')}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6">
                      <InfoRow label={t('intake.cooingAt')} value={intake.cooingAt} t={t} />
                      <InfoRow label={t('intake.babblingAt')} value={intake.babblingAt} t={t} />
                      <InfoRow label={t('intake.firstWordsAt')} value={intake.firstWordsAt} t={t} />
                      <InfoRow
                        label={t('intake.phraseSpeechAt')}
                        value={intake.phraseSpeechAt}
                        t={t}
                      />
                    </div>
                    <InfoRow
                      label={t('intake.speechRegression')}
                      value={intake.speechRegression}
                      t={t}
                    />
                    <InfoRow
                      label={t('intake.understandsSpeech')}
                      value={intake.understandsSpeech}
                      t={t}
                    />
                    <InfoRow label={t('intake.usesGestures')} value={intake.usesGestures} t={t} />
                    <InfoRow label={t('intake.hasEcholalia')} value={intake.hasEcholalia} t={t} />
                    {(intake.speechFeatures ?? []).length > 0 && (
                      <InfoRow
                        label={t('intake.speechFeatures')}
                        value={intake.speechFeatures}
                        t={t}
                      />
                    )}
                  </div>
                )}
                {(intake.eyeContact || intake.respondsToName) && (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wide">
                      {t('intake.socialDevelopment')}
                    </p>
                    <InfoRow label={t('intake.eyeContact')} value={intake.eyeContact} t={t} />
                    <InfoRow
                      label={t('intake.respondsToName')}
                      value={intake.respondsToName}
                      t={t}
                    />
                    <InfoRow
                      label={t('intake.likedCommunication')}
                      value={intake.likedCommunication}
                      t={t}
                    />
                    <InfoRow
                      label={t('intake.playedRoleGames')}
                      value={intake.playedRoleGames}
                      t={t}
                    />
                    {(intake.behaviorFeatures ?? []).length > 0 && (
                      <InfoRow
                        label={t('intake.behaviorFeatures')}
                        value={intake.behaviorFeatures}
                        t={t}
                      />
                    )}
                  </div>
                )}
              </OverviewCard>
            )}

            {/* Pregnancy + Birth */}
            {(intake.gestationWeeks ||
              intake.birthTypes ||
              intake.weightAtBirth ||
              intake.apgarScore) && (
              <OverviewCard
                icon={<Baby className="w-4 h-4" />}
                title={t('intake.pregnancyAndBirth')}
                accent="blue"
              >
                <div className="grid grid-cols-2 gap-x-6">
                  <InfoRow label={t('intake.gestationWeeks')} value={intake.gestationWeeks} t={t} />
                  <InfoRow label={t('intake.weightAtBirth')} value={intake.weightAtBirth} t={t} />
                  <InfoRow label={t('intake.heightAtBirth')} value={intake.heightAtBirth} t={t} />
                  <InfoRow label={t('intake.apgarScore')} value={intake.apgarScore} t={t} />
                </div>
                <InfoRow label={t('intake.birthTypes')} value={intake.birthTypes} t={t} />
                <InfoRow
                  label={t('intake.pregnancyComplications')}
                  value={intake.pregnancyComplications}
                  t={t}
                />
                <InfoRow
                  label={t('intake.pregnancyFactors')}
                  value={intake.pregnancyFactors}
                  t={t}
                />
                <InfoRow
                  label={t('intake.birthComplications')}
                  value={intake.birthComplications}
                  t={t}
                />
                <InfoRow label={t('intake.birthFactors')} value={intake.birthFactors} t={t} />
                <InfoRow
                  label={t('intake.neededResuscitation')}
                  value={intake.neededResuscitation}
                  t={t}
                />
                <InfoRow label={t('intake.inIncubator')} value={intake.inIncubator} t={t} />
              </OverviewCard>
            )}

            {/* Health */}
            {((intake.healthConditions ?? []).length > 0 ||
              intake.longTermMedications ||
              intake.hospitalizations) && (
              <OverviewCard
                icon={<Stethoscope className="w-4 h-4" />}
                title={t('intake.health')}
                accent="amber"
              >
                <InfoRow
                  label={t('intake.healthConditions')}
                  value={intake.healthConditions}
                  t={t}
                />
                {intake.healthConditionsOther && (
                  <InfoRow label={t('intake.other')} value={intake.healthConditionsOther} t={t} />
                )}
                <InfoRow
                  label={t('intake.hospitalizations')}
                  value={intake.hospitalizations}
                  t={t}
                />
                <InfoRow
                  label={t('intake.longTermMedications')}
                  value={intake.longTermMedications}
                  t={t}
                />
                <InfoRow label={t('intake.breastfed')} value={intake.breastfed} t={t} />
                <InfoRow label={t('intake.selectiveEating')} value={intake.selectiveEating} t={t} />
                <InfoRow label={t('intake.sleepDisorders')} value={intake.sleepDisorders} t={t} />
              </OverviewCard>
            )}

            {/* Family history */}
            {(intake.familyConditions ?? []).length > 0 && (
              <OverviewCard
                icon={<Users className="w-4 h-4" />}
                title={t('intake.familyHistory')}
                accent="violet"
              >
                <InfoRow
                  label={t('intake.familyConditions')}
                  value={intake.familyConditions}
                  t={t}
                />
                <InfoRow
                  label={t('intake.familyConditionsWho')}
                  value={intake.familyConditionsWho}
                  t={t}
                />
              </OverviewCard>
            )}

            {/* Self-care */}
            {(intake.selfCareSkills ?? []).length > 0 && (
              <OverviewCard
                icon={<Award className="w-4 h-4" />}
                title={t('intake.selfCare')}
                accent="teal"
              >
                <InfoRow label={t('intake.selfCareSkills')} value={intake.selfCareSkills} t={t} />
              </OverviewCard>
            )}

            {/* Additional */}
            {intake.additionalInfo && (
              <OverviewCard
                icon={<FileText className="w-4 h-4" />}
                title={t('intake.additionalInfo')}
                accent="blue"
              >
                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                  {intake.additionalInfo}
                </p>
              </OverviewCard>
            )}
          </>
        ) : (
          <div className="bg-white rounded-3xl border-2 border-dashed border-gray-200 p-8 text-center">
            <ClipboardList className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-gray-600 mb-1">{t('intake.emptyTitle')}</h3>
            <p className="text-xs text-gray-400 max-w-xs mx-auto leading-relaxed">
              {t('intake.emptyDescription')}
            </p>
          </div>
        )}
      </div>

      {/* ── Right column: timeline + tasks ── */}
      <div className="space-y-5">
        {/* Progress timeline */}
        <div className="rounded-3xl border border-gray-100 bg-white shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-gray-400" />
            <h3 className="text-sm font-semibold text-gray-900">{t('progressTimeline')}</h3>
            <span className="ml-auto text-xs text-gray-300">{t('last30Days')}</span>
          </div>
          {activeTimeline.length > 0 ? (
            <div className="space-y-0 max-h-[340px] overflow-y-auto">
              {activeTimeline.map((day, i) => (
                <div key={day.date} className="flex gap-3 group">
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                        day.tasksCompleted === day.tasksAttempted && day.tasksAttempted > 0
                          ? 'bg-green-400'
                          : day.tasksCompleted > 0
                            ? 'bg-teal-400'
                            : 'bg-gray-200'
                      }`}
                    />
                    {i < activeTimeline.length - 1 && (
                      <div className="w-px flex-1 bg-gray-100 my-1 min-h-[16px]" />
                    )}
                  </div>
                  <div className="pb-3 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <p className="text-xs font-semibold text-gray-700 truncate">
                        {formatDate(day.date)}
                      </p>
                      {day.feedback && (
                        <div className="flex items-center gap-1 flex-shrink-0">
                          {getFeedbackIcon(day.feedback.mood)}
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-gray-400">
                      {t('timelineSummary', {
                        completed: day.tasksCompleted,
                        attempted: day.tasksAttempted,
                      })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <Calendar className="w-7 h-7 text-gray-200 mx-auto mb-2" />
              <p className="text-xs text-gray-400">{t('noActivityLast30Days')}</p>
            </div>
          )}
        </div>

        {/* Recent tasks */}
        {childDetail.recentTasks?.length > 0 && (
          <div className="rounded-3xl border border-gray-100 bg-white shadow-sm p-5">
            <div className="flex items-center gap-2 mb-3">
              <Target className="w-4 h-4 text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-900">{t('recentTasks')}</h3>
            </div>
            <div className="space-y-1">
              {childDetail.recentTasks.slice(0, 6).map((task) => (
                <div key={task.id} className="flex items-center gap-2.5 py-1.5">
                  {task.status === 'completed' ? (
                    <CheckCircle className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-gray-300  flex-shrink-0" />
                  )}
                  <span
                    className={`text-xs truncate ${task.status === 'completed' ? 'text-gray-400 line-through' : 'text-gray-700'}`}
                  >
                    {task.title}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
