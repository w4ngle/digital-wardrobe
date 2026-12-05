import { NextResponse } from 'next/server'
import { hasValidSession } from '@/lib/telegram-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { signItemPhotos } from '@/lib/server-photos'
import { moscowDate } from '@/lib/date'
import { markWornWithoutRpc, unmarkWornWithoutRpc } from '@/lib/wear-fallback'

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await hasValidSession()) return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 })

  const { id } = await params
  let { data, error } = await getSupabaseAdmin().rpc('mark_items_worn', { p_item_ids: [id] })
  if (error?.code === 'PGRST202') {
    try {
      data = [await markWornWithoutRpc(id)]
      error = null
    } catch (fallbackError) {
      return NextResponse.json({ error: (fallbackError as Error).message }, { status: 500 })
    }
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const [item] = await signItemPhotos(data || [])
  if (!item) return NextResponse.json({ error: 'Вещь не найдена' }, { status: 404 })
  return NextResponse.json(item)
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await hasValidSession()) return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 })

  const { id } = await params
  const since = new Date(`${moscowDate()}T00:00:00+03:00`)
  let { data, error } = await getSupabaseAdmin().rpc('unmark_items_worn', { p_item_ids: [id], p_since: since.toISOString() })
  if (error?.code === 'PGRST202') {
    try {
      data = [await unmarkWornWithoutRpc(id, since.toISOString())]
      error = null
    } catch (fallbackError) {
      return NextResponse.json({ error: (fallbackError as Error).message }, { status: 500 })
    }
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const [item] = await signItemPhotos(data || [])
  return item ? NextResponse.json(item) : NextResponse.json({ error: 'Вещь не найдена' }, { status: 404 })
}
