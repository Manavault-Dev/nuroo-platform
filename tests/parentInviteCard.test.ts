import { createElement, type FC } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

import ru from '@/messages/ru.json'
import en from '@/messages/en.json'
import ky from '@/messages/ky.json'

// the card loads on the client; its first frame is the loading skeleton. The texts it uses
// are checked here so no language is left with a raw key on screen.
vi.mock('@/lib/b2b/api', () => ({ apiClient: {} }))
vi.mock('@/components/ui/AlertDialog', () => ({
  useAlert: () => ({ alert: vi.fn(), confirm: vi.fn() }),
}))
vi.mock('@/app/[locale]/(b2b)/b2b/invites/invitesHelpers', () => ({ ChildInviteQr: () => null }))

import { ParentInviteCard } from '@/components/b2b/child/ParentInviteCard'

const KEYS = [
  'title',
  'hint',
  'get',
  'readyTitle',
  'readyHint',
  'qrHint',
  'sendWhatsapp',
  'copy',
  'copied',
  'copyManually',
  'shareMessage',
  'newLink',
  'newLinkHint',
  'newConfirm',
  'reviewTitle',
  'reviewHintAdmin',
  'reviewHintSpecialist',
  'approve',
  'reject',
  'failed',
]

const messagesOf = (m: typeof ru) =>
  (m.b2b.pages.childProfile as unknown as { invite: Record<string, string> }).invite

describe('ParentInviteCard', () => {
  it('renders without crashing while it loads', () => {
    const html = renderToStaticMarkup(
      createElement(
        NextIntlClientProvider as unknown as FC<Record<string, unknown>>,
        { locale: 'ru', messages: ru },
        createElement(ParentInviteCard, {
          orgId: 'o1',
          childId: 'c1',
          childName: 'Айдана',
          isAdmin: false,
          onConnected: vi.fn(),
        })
      )
    )
    expect(html).toContain('animate-pulse')
  })

  it.each([
    ['ru', ru],
    ['en', en],
    ['ky', ky],
  ])('has every text in %s', (_locale, messages) => {
    const invite = messagesOf(messages as typeof ru)
    for (const key of KEYS) expect(invite[key], key).toBeTruthy()
    expect(invite.shareMessage).toContain('{name}')
    expect(invite.shareMessage).toContain('{url}')
  })
})
