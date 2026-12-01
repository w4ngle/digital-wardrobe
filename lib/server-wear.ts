import { getSupabaseAdmin } from './supabase-admin'
import { Item } from './supabase'

type WearResult = { data: Item[], error: Error | null }

export async function markItemsWorn(itemIds: string[]): Promise<WearResult> {
  const admin = getSupabaseAdmin()
  const now = new Date().toISOString()
  const { error: historyError } = await admin.from('wear_history').insert(itemIds.map((item_id) => ({ item_id, worn_at: now })))
  if (historyError) return { data: [], error: new Error(historyError.message) }
  const { data, error } = await admin.from('items').update({ last_worn_at: now }).in('id', itemIds).select()
  if (error) return { data: [], error: new Error(error.message) }
  for (const id of itemIds) {
    const { data: item } = await admin.from('items').select('wear_count,wears_since_wash').eq('id', id).single()
    if (item) await admin.from('items').update({ wear_count: (item.wear_count || 0) + 1, wears_since_wash: (item.wears_since_wash || 0) + 1 }).eq('id', id)
  }
  return { data: (data || []) as Item[], error: null }
}

export async function unmarkItemsWorn(itemIds: string[], since: string): Promise<WearResult> {
  const admin = getSupabaseAdmin()
  const { data: history, error: historyError } = await admin.from('wear_history').select('id,item_id,worn_at').in('item_id', itemIds).gte('worn_at', since).order('worn_at', { ascending: false })
  if (historyError) return { data: [], error: new Error(historyError.message) }
  const latest = new Map<string, { id: string }>()
  for (const record of history || []) if (!latest.has(record.item_id)) latest.set(record.item_id, record)
  const ids = [...latest.values()].map((record) => record.id)
  if (ids.length) {
    const { error } = await admin.from('wear_history').delete().in('id', ids)
    if (error) return { data: [], error: new Error(error.message) }
  }
  for (const itemId of latest.keys()) {
    const { data: item } = await admin.from('items').select('wear_count,wears_since_wash').eq('id', itemId).single()
    const { data: last } = await admin.from('wear_history').select('worn_at').eq('item_id', itemId).order('worn_at', { ascending: false }).limit(1).maybeSingle()
    if (item) await admin.from('items').update({ wear_count: Math.max(0, (item.wear_count || 0) - 1), wears_since_wash: Math.max(0, (item.wears_since_wash || 0) - 1), last_worn_at: last?.worn_at || null }).eq('id', itemId)
  }
  const { data, error } = await admin.from('items').select('*').in('id', itemIds)
  return { data: (data || []) as Item[], error: error ? new Error(error.message) : null }
}

export async function setItemsLaundry(itemIds: string[], since: string, laundry: boolean, returnAt: string) {
  const admin = getSupabaseAdmin()
  if (laundry) {
    const { error } = await admin.from('items').update({ availability: 'laundry', laundry_return_at: returnAt }).in('id', itemIds)
    if (error) return new Error(error.message)
  }
  const { error } = await admin.from('wear_history').update({ laundry_decision: laundry ? 'laundry' : 'keep' }).in('item_id', itemIds).gte('worn_at', since)
  return error ? new Error(error.message) : null
}
