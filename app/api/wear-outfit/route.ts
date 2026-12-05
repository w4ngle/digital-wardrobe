import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { hasValidSession } from '@/lib/telegram-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { signItemPhotos } from '@/lib/server-photos'
import { moscowDate } from '@/lib/date'
import { markWornWithoutRpc, unmarkWornWithoutRpc } from '@/lib/wear-fallback'

const Input = z.object({
  itemIds: z.array(z.string().uuid()).min(1).max(10).refine((ids) => new Set(ids).size === ids.length),
  worn: z.boolean(),
})

export async function POST(request: NextRequest) {
  if (!await hasValidSession()) return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 })
  const parsed = Input.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте состав образа' }, { status: 400 })

  const { itemIds, worn } = parsed.data
  const result = worn
    ? await getSupabaseAdmin().rpc('mark_items_worn', { p_item_ids: itemIds })
    : await getSupabaseAdmin().rpc('unmark_items_worn', { p_item_ids: itemIds, p_since: `${moscowDate()}T00:00:00+03:00` })
  if (result.error?.code === 'PGRST202') {
    try {
      const since = `${moscowDate()}T00:00:00+03:00`
      const items = []
      for (const id of itemIds) items.push(worn ? await markWornWithoutRpc(id) : await unmarkWornWithoutRpc(id, since))
      return NextResponse.json(await signItemPhotos(items))
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 500 })
    }
  }
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 })
  return NextResponse.json(await signItemPhotos(result.data || []))
}
