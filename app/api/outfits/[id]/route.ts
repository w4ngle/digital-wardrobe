import { NextRequest, NextResponse } from 'next/server'
import { allowedTelegramUserIds, hasOwnerSession, hasValidSession } from '@/lib/telegram-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { z } from 'zod'

const OutfitUpdate = z.object({
  is_favorite: z.boolean().optional(),
  planned_for: z.iso.date().nullable().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  proposal_status: z.enum(['saved', 'pending', 'accepted', 'declined', 'will_wear']).optional(),
  owner_reaction: z.string().trim().max(200).nullable().optional(),
  feedback_reasons: z.array(z.string().trim().min(1).max(80)).max(6).optional(),
  name: z.string().trim().min(1).max(100).optional(),
  occasion: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  itemIds: z.array(z.string().uuid()).min(1).max(10).refine((ids) => new Set(ids).size === ids.length).optional(),
})

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await hasValidSession()) return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 })
  const parsed = OutfitUpdate.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте данные образа' }, { status: 400 })

  if ((parsed.data.proposal_status !== undefined || parsed.data.owner_reaction !== undefined) && !await hasOwnerSession()) {
    return NextResponse.json({ error: 'Ответить на предложение может только получательница' }, { status: 403 })
  }

  const { id } = await params
  const admin = getSupabaseAdmin()
  const { itemIds, ...updates } = parsed.data
  if (itemIds) {
    const { data: selectedItems, error: itemsError } = await admin.from('items').select('id, availability').in('id', itemIds)
    if (itemsError) return NextResponse.json({ error: 'Не удалось проверить вещи образа' }, { status: 500 })
    if (selectedItems?.length !== itemIds.length || selectedItems.some((item) => item.availability && item.availability !== 'available')) {
      return NextResponse.json({ error: 'В образе есть недоступная или удалённая вещь' }, { status: 400 })
    }
  }
  const { data, error } = Object.keys(updates).length
    ? await admin.from('outfits').update(updates).eq('id', id).select().single()
    : await admin.from('outfits').select().eq('id', id).single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (itemIds) {
    const { error: replaceError } = await admin.rpc('replace_outfit_items', { p_outfit_id: id, p_item_ids: itemIds })
    if (replaceError) return NextResponse.json({ error: replaceError.message }, { status: 500 })
  }
  let notification_warning: string | undefined
  if (parsed.data.proposal_status && process.env.TELEGRAM_BOT_TOKEN && allowedTelegramUserIds()[1]) {
    const labels = { accepted: 'Образ понравился 🤍', declined: 'Сегодня не подошёл', will_wear: 'Этот образ наденут ✨', saved: 'Образ сохранён', pending: 'Предложение ждёт ответа' }
    try {
      const notification = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ chat_id: allowedTelegramUserIds()[1], text: labels[parsed.data.proposal_status] }) })
      if (!notification.ok) notification_warning = 'Ответ сохранён, но уведомление не отправилось'
    } catch { notification_warning = 'Ответ сохранён, но уведомление не отправилось' }
  }
  return NextResponse.json({ ...data, notification_warning })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!await hasValidSession()) return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 })

  const { id } = await params
  const { error } = await getSupabaseAdmin().from('outfits').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
