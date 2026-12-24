import { telegramDeliveryChat } from '@/lib/telegram-delivery'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { isCronRequest } from '@/lib/cron-auth'

export async function GET(request: Request) {
  if (!isCronRequest(request)) return new Response('Unauthorized', { status: 401 })
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) return new Response('Telegram is not configured', { status: 500 })
  const chatId = await telegramDeliveryChat().catch(() => undefined)
  if (chatId === undefined) return new Response('Unable to verify Telegram onboarding', { status: 503 })
  if (!chatId) return Response.json({ ok: true, skipped: 'owner has not started the bot' })

  const month = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit' })
  const start = new Date(`${month}-01T00:00:00+03:00`)
  const [year, monthNumber] = month.split('-').map(Number)
  const previous = new Date(Date.UTC(year, monthNumber - 2, 1) - 3 * 60 * 60 * 1000)
  const admin = getSupabaseAdmin()
  const [{ data: items, error: itemsError }, { data: history, error: historyError }] = await Promise.all([
    admin.from('items').select('id, custom_name, description, subcategory, category, wear_count, is_favorite'),
    admin.from('wear_history').select('item_id, worn_at').gte('worn_at', previous.toISOString()),
  ])
  if (itemsError || historyError) return new Response(itemsError?.message || historyError?.message || 'Database error', { status: 500 })
  const currentRows = history?.filter((row) => new Date(row.worn_at) >= start) || []
  const previousRows = history?.filter((row) => new Date(row.worn_at) < start) || []
  const counts = currentRows.reduce<Record<string, number>>((result, row) => { result[row.item_id] = (result[row.item_id] || 0) + 1; return result }, {})
  const mostWorn = [...(items || [])].sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0))[0]
  const forgotten = (items || []).filter((item) => !counts[item.id]).slice(0, 3)
  const name = (item: NonNullable<typeof mostWorn>) => item.custom_name || item.description || item.subcategory || item.category
  const change = currentRows.length - previousRows.length
  const text = `Итоги гардероба за месяц ✨\n\nНадеваний: ${currentRows.length} (${change >= 0 ? '+' : ''}${change} к прошлому месяцу)\nЛюбимая вещь: ${mostWorn && counts[mostWorn.id] ? name(mostWorn) : 'пока не определилась'}\nВ избранном: ${(items || []).filter((item) => item.is_favorite).length}\n\nДавно не появлялись:\n${forgotten.length ? forgotten.map((item) => `• ${name(item)}`).join('\n') : 'Все вещи были в деле 🤍'}`
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ chat_id: chatId, text }) })
  return response.ok ? Response.json({ ok: true }) : new Response('Telegram API error', { status: 502 })
}
