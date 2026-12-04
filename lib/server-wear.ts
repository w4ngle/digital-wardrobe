import { getSupabaseAdmin } from './supabase-admin'

export async function setItemsLaundry(itemIds: string[], since: string, laundry: boolean, returnAt: string) {
  const admin = getSupabaseAdmin()
  if (laundry) {
    const { error } = await admin.from('items').update({ availability: 'laundry', laundry_return_at: returnAt }).in('id', itemIds)
    if (error) return new Error(error.message)
  }
  const { error } = await admin.from('wear_history').update({ laundry_decision: laundry ? 'laundry' : 'keep' }).in('item_id', itemIds).gte('worn_at', since)
  return error ? new Error(error.message) : null
}
