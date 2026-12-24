import { beforeEach, describe, expect, it, vi } from 'vitest'

const { ownerIds, state } = vi.hoisted(() => ({
  ownerIds: vi.fn(),
  state: vi.fn(),
}))

vi.mock('./telegram-auth', () => ({ allowedTelegramUserIds: ownerIds }))
vi.mock('./supabase-admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({ select: () => ({ eq: (_field: string, id: number) => ({
      maybeSingle: () => state(id),
    }) }) }),
  }),
}))

import { telegramDeliveryChat } from './telegram-delivery'

describe('scheduled Telegram delivery', () => {
  beforeEach(() => {
    ownerIds.mockReset()
    state.mockReset()
  })

  it('does not send to either account before the owner starts the bot', async () => {
    ownerIds.mockReturnValue([10, 20])
    state.mockResolvedValue({ data: null, error: null })
    expect(await telegramDeliveryChat()).toBeNull()
    expect(state).toHaveBeenCalledExactlyOnceWith(10)
  })

  it('targets the owner after a successful welcome', async () => {
    ownerIds.mockReturnValue([10, 20])
    state.mockResolvedValue({ data: { welcome_shown_at: '2026-12-01T10:00:00Z' }, error: null })
    expect(await telegramDeliveryChat()).toBe(10)
  })

  it('stops delivery when the onboarding table cannot be read', async () => {
    ownerIds.mockReturnValue([10, 20])
    state.mockResolvedValue({ data: null, error: { code: 'PGRST205' } })
    await expect(telegramDeliveryChat()).rejects.toThrow('Unable to verify Telegram onboarding')
  })
})
