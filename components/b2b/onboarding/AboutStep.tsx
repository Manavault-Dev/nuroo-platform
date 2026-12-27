import { FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { clsx } from 'clsx'
import { FieldError, inputClass, LABEL, PRIMARY_BUTTON, Steps } from '@/components/b2b/auth/parts'
import { COUNTRIES, ORG_CATEGORIES } from '@/lib/b2b/countries'
import {
  currencyFor,
  SPECIALTIES,
  type About,
  type AboutError,
  type SpecialtyKey,
} from '@/lib/b2b/onboarding'
import { Chip, HINT, Switch, TEXT_BUTTON, TITLE } from './ui'
import { PhotoField } from './PhotoField'

const CENTRE_TYPES = ['development_center', 'kindergarten', 'school', 'other'] as const

const toggle = <T,>(list: T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item]

interface Props {
  about: About
  onChange: (patch: Partial<About>) => void
  errors: AboutError[]
  busy: boolean
  /** Only before the organization exists. */
  canChooseKind: boolean
  onSubmit: () => void
  onLater: () => void
  onInvite: () => void
}

export function AboutStep(props: Props) {
  const { about, onChange, errors, busy, canChooseKind, onSubmit, onLater, onInvite } = props
  const t = useTranslations('b2b.onboarding')
  const locale = useLocale() as 'ru' | 'en' | 'ky'
  const specialist = about.kind === 'specialist'
  const invalid = (field: AboutError) => errors.includes(field)
  const specialtyKeys: SpecialtyKey[] = [...SPECIALTIES.map((s) => s.key), 'other']
  const currency = currencyFor(about.country)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }

  return (
    <form onSubmit={submit} noValidate>
      {specialist && <Steps current={1} total={3} label={t('step', { n: 1, total: 3 })} />}
      <h1 className={TITLE}>{t(specialist ? 'aboutTitle' : 'centreTitle')}</h1>
      <p className={HINT}>{t(specialist ? 'aboutText' : 'centreText')}</p>

      <div className="mt-5 space-y-4">
        {canChooseKind && (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('kindLabel')}>
            <Chip selected={specialist} onClick={() => onChange({ kind: 'specialist' })}>
              {t('kindSpecialist')}
            </Chip>
            <Chip selected={!specialist} onClick={() => onChange({ kind: 'development_center' })}>
              {t('kindCentre')}
            </Chip>
          </div>
        )}

        <PhotoField
          file={about.photo}
          onChange={(photo) => onChange({ photo })}
          logo={!specialist}
        />

        <div>
          <label htmlFor="name" className={LABEL}>
            {t(specialist ? 'yourName' : 'centreName')}
          </label>
          <input
            id="name"
            autoComplete={specialist ? 'name' : 'organization'}
            value={about.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className={inputClass(invalid('name'))}
            aria-invalid={invalid('name') || undefined}
          />
          <FieldError id="name-error">
            {invalid('name') && t(specialist ? 'errorYourName' : 'errorCentreName')}
          </FieldError>
        </div>

        <div className={clsx('grid gap-3', !specialist && 'grid-cols-2')}>
          <div>
            <label htmlFor="country" className={LABEL}>
              {t('country')}
            </label>
            <select
              id="country"
              value={about.country}
              onChange={(e) => onChange({ country: e.target.value })}
              className={inputClass()}
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c[locale]}
                </option>
              ))}
            </select>
          </div>
          {!specialist && (
            <div>
              <label htmlFor="centreType" className={LABEL}>
                {t('centreType')}
              </label>
              <select
                id="centreType"
                value={about.centreType}
                onChange={(e) => onChange({ centreType: e.target.value as About['centreType'] })}
                className={inputClass()}
              >
                {CENTRE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`type_${type}`)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <fieldset>
          <legend className={LABEL}>{t(specialist ? 'specialty' : 'directions')}</legend>
          <div className="flex flex-wrap gap-2">
            {specialist
              ? specialtyKeys.map((key) => (
                  <Chip
                    key={key}
                    selected={about.specialties.includes(key)}
                    onClick={() => onChange({ specialties: toggle(about.specialties, key) })}
                  >
                    {t(`specialty_${key}`)}
                  </Chip>
                ))
              : ORG_CATEGORIES.map((c) => (
                  <Chip
                    key={c.key}
                    selected={about.categories.includes(c.key)}
                    onClick={() => onChange({ categories: toggle(about.categories, c.key) })}
                  >
                    {c[locale]}
                  </Chip>
                ))}
          </div>
          {specialist && about.specialties.includes('other') && (
            <input
              aria-label={t('customSpecialty')}
              placeholder={t('customSpecialty')}
              maxLength={80}
              value={about.customSpecialty}
              onChange={(e) => onChange({ customSpecialty: e.target.value })}
              className={clsx(inputClass(), 'mt-2')}
            />
          )}
          <FieldError id="specialty-error">
            {invalid('specialty') && t('errorSpecialty')}
          </FieldError>
        </fieldset>

        {specialist && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="price" className={LABEL}>
                {t('price', { currency: currency === 'KGS' ? t('som') : currency })}
              </label>
              <input
                id="price"
                inputMode="numeric"
                placeholder="1500"
                value={about.price}
                onChange={(e) => onChange({ price: e.target.value.replace(/\D/g, '') })}
                className={inputClass(invalid('price'))}
                aria-invalid={invalid('price') || undefined}
              />
              <FieldError id="price-error">{invalid('price') && t('errorPrice')}</FieldError>
            </div>
            <div>
              <label htmlFor="duration" className={LABEL}>
                {t('duration')}
              </label>
              <input
                id="duration"
                inputMode="numeric"
                placeholder="45"
                value={about.duration}
                onChange={(e) => onChange({ duration: e.target.value.replace(/\D/g, '') })}
                className={inputClass(invalid('duration'))}
                aria-invalid={invalid('duration') || undefined}
              />
              <FieldError id="duration-error">
                {invalid('duration') && t('errorDuration')}
              </FieldError>
            </div>
          </div>
        )}

        <Switch
          checked={about.publish}
          onChange={(publish) => onChange({ publish })}
          label={t('publish')}
          hint={t('publishHint')}
        />

        <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
          {busy ? t('saving') : t('next')}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap justify-center gap-x-6">
        <button type="button" disabled={busy} onClick={onLater} className={TEXT_BUTTON}>
          {t('later')}
        </button>
        {canChooseKind && (
          <button type="button" disabled={busy} onClick={onInvite} className={TEXT_BUTTON}>
            {t('haveInvite')}
          </button>
        )}
      </div>
    </form>
  )
}
