import 'server-only'

import { getSupabaseAdmin } from './supabase-admin'

const admin = () => getSupabaseAdmin()

export async function markWornWithoutRpc(id: string) {
  const { data: item, error: itemError } = await admin().from('items').select('*').eq('id', id).single()
  if (itemError || !item) throw new Error(itemError?.message || 'Вещь не найдена')

  const wornAt = new Date().toISOString()
  const { data: history, error: historyError } = await admin().from('wear_history').insert({ item_id: id, worn_at: wornAt }).select('id').single()
  if (historyError || !history) throw new Error(historyError?.message || 'Не удалось сохранить носку')

  const updated = await admin().from('items').update({
    wear_count: (item.wear_count || 0) + 1,
    wears_since_wash: (item.wears_since_wash || 0) + 1,
    last_worn_at: wornAt,
  }).eq('id', id).select('*').single()
  if (updated.error) {
    await admin().from('wear_history').delete().eq('id', history.id)
    throw new Error(updated.error.message)
  }
  return updated.data
}

export async function unmarkWornWithoutRpc(id: string, since: string) {
  const { data: history, error: historyError } = await admin().from('wear_history').select('*').eq('item_id', id).gte('worn_at', since).order('worn_at', { ascending: false }).limit(1).maybeSingle()
  if (historyError) throw new Error(historyError.message)
  const { data: item, error: itemError } = await admin().from('items').select('*').eq('id', id).single()
  if (itemError || !item) throw new Error(itemError?.message || 'Вещь не найдена')
  if (!history) return item

  const { error: deleteError } = await admin().from('wear_history').delete().eq('id', history.id)
  if (deleteError) throw new Error(deleteError.message)
  const { data: previous } = await admin().from('wear_history').select('worn_at').eq('item_id', id).order('worn_at', { ascending: false }).limit(1).maybeSingle()
  const updated = await admin().from('items').update({
    wear_count: Math.max(0, (item.wear_count || 0) - 1),
    wears_since_wash: Math.max(0, (item.wears_since_wash || 0) - 1),
    last_worn_at: previous?.worn_at || null,
  }).eq('id', id).select('*').single()
  if (updated.error) {
    await admin().from('wear_history').insert(history)
    throw new Error(updated.error.message)
  }
  return updated.data
}
