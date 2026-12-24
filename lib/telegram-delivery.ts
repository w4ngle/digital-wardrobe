import { allowedTelegramUserIds } from './telegram-auth'
import { getSupabaseAdmin } from './supabase-admin'

export async function telegramDeliveryChat() {
  const ownerId = allowedTelegramUserIds()[0]
  if (!ownerId) return null

  const { data, error } = await getSupabaseAdmin().from('telegram_user_state')
    .select('welcome_shown_at').eq('telegram_user_id', ownerId).maybeSingle()
  if (error) throw new Error('Unable to verify Telegram onboarding')
  return data?.welcome_shown_at ? ownerId : null
}
