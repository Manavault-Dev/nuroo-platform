import { getAuth } from '../../infrastructure/database/firebase.js'
import { config } from '../../config/index.js'
import { getEmailProvider } from '../../modules/email/resend.provider.js'
import { dispatch } from '../../modules/notifications/index.js'

/**
 * Messages around the "this is my organization" claim flow:
 *  - the Nuroo team gets an email when a claim arrives (otherwise it sits in
 *    the admin list unnoticed), and
 *  - the claimant is told when the claim is approved or rejected, and what to
 *    do next (sign in at usenuroo.com/b2b with the same account).
 *
 * Every function here is best-effort: it logs and swallows errors so a mail
 * or push failure can never fail the claim request itself.
 */

const DEFAULT_CLAIMS_EMAIL = 'support@usenuroo.com'
const SUPPORT_EMAIL = 'support@usenuroo.com'

function webBase(): string {
  return (config.NEXT_PUBLIC_B2B_URL || 'https://usenuroo.com').replace(/\/+$/, '')
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Header-safe single line (no control characters / newlines). */
function oneLine(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
}

interface AccountInfo {
  email: string | null
  name: string | null
  phone: string | null
}

async function lookupAccount(uid: string): Promise<AccountInfo> {
  try {
    const user = await getAuth().getUser(uid)
    return {
      email: user.email ?? null,
      name: user.displayName ?? null,
      phone: user.phoneNumber ?? null,
    }
  } catch {
    return { email: null, name: null, phone: null }
  }
}

export interface ClaimSubmittedInfo {
  orgId: string
  orgName: string
  claimId: string
  uid: string
  contactName?: string | null
  contactPhone?: string | null
  note?: string | null
}

/** Email the Nuroo team that a new claim needs review. */
export async function notifyAdminsClaimSubmitted(info: ClaimSubmittedInfo): Promise<void> {
  try {
    const account = await lookupAccount(info.uid)
    const to = process.env.CLAIMS_NOTIFY_EMAIL || DEFAULT_CLAIMS_EMAIL
    const reviewUrl = `${webBase()}/b2b/admin/org-claims`

    const rows: Array<[string, string]> = [
      ['Организация', info.orgName],
      ['Контактное лицо', info.contactName || '—'],
      ['Телефон / WhatsApp', info.contactPhone || '—'],
      ['Комментарий', info.note || '—'],
      ['Аккаунт', account.email || account.phone || info.uid],
    ]

    const html = `
      <p>Владелец просит подключить организацию к Nuroo.</p>
      <table cellpadding="6" style="border-collapse:collapse">
        ${rows
          .map(
            ([label, value]) =>
              `<tr><td style="color:#6b7280">${escapeHtml(label)}</td><td><b>${escapeHtml(value)}</b></td></tr>`
          )
          .join('')}
      </table>
      <p><a href="${escapeHtml(reviewUrl)}">Открыть заявки в админке</a></p>
    `
    const text =
      rows.map(([label, value]) => `${label}: ${value}`).join('\n') + `\n\nЗаявки: ${reviewUrl}`

    await getEmailProvider().send({
      to,
      subject: oneLine(`Заявка на подключение: ${info.orgName}`),
      html,
      text,
      replyTo: account.email ?? undefined,
    })
  } catch (error) {
    console.error('[OrgClaims] Failed to notify admins about a new claim:', error)
  }
}

export interface ClaimDecisionInfo {
  approved: boolean
  orgId: string
  orgName: string
  claimId: string
  uid: string
  reason?: string | null
}

/** Tell the claimant the outcome (in-app + push, and email when we have one). */
export async function notifyClaimantDecision(info: ClaimDecisionInfo): Promise<void> {
  const loginUrl = `${webBase()}/b2b`
  const name = info.orgName || 'организация'

  const title = info.approved ? 'Организацию подключили' : 'Заявку не удалось подтвердить'
  const body = info.approved
    ? `«${name}»: теперь вы администратор. Войдите на ${loginUrl.replace(/^https?:\/\//, '')} с этим же аккаунтом.`
    : `«${name}»: ${info.reason || 'мы не смогли подтвердить, что вы представляете эту организацию.'} Напишите нам: ${SUPPORT_EMAIL}`

  try {
    await dispatch({
      userId: info.uid,
      orgId: info.orgId,
      role: 'parent',
      type: info.approved ? 'org_claim_approved' : 'org_claim_rejected',
      category: 'organizationUpdates',
      title,
      body,
      metadata: { orgId: info.orgId },
      priority: 'high',
      dedupKey: `org_claim:${info.claimId}:${info.approved ? 'approved' : 'rejected'}`,
    })
  } catch (error) {
    console.error('[OrgClaims] Failed to send the in-app notification:', error)
  }

  try {
    const account = await lookupAccount(info.uid)
    if (!account.email) return

    const html = info.approved
      ? `
        <p>Заявку на подключение «${escapeHtml(name)}» одобрили. Теперь вы администратор организации.</p>
        <p><b>Как войти:</b></p>
        <ol>
          <li>Откройте <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a></li>
          <li>Войдите с этим же аккаунтом (${escapeHtml(account.email)})</li>
          <li>Организация появится в кабинете. Бесплатный пробный период уже запущен.</li>
        </ol>
        <p>Нужна помощь: ${SUPPORT_EMAIL}</p>
      `
      : `
        <p>Заявку на подключение «${escapeHtml(name)}» не удалось подтвердить.</p>
        ${info.reason ? `<p>${escapeHtml(info.reason)}</p>` : ''}
        <p>Если это ошибка, напишите нам: ${SUPPORT_EMAIL}</p>
      `

    await getEmailProvider().send({
      to: account.email,
      subject: oneLine(
        info.approved
          ? `Организацию «${name}» подключили к Nuroo`
          : `Заявка на подключение «${name}»`
      ),
      html,
      text: body,
      replyTo: SUPPORT_EMAIL,
    })
  } catch (error) {
    console.error('[OrgClaims] Failed to email the claimant about the decision:', error)
  }
}
