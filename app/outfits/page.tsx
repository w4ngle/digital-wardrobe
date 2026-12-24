'use client'

import { useEffect, useState } from 'react'
import { createOutfit, deleteOutfit, editOutfit, getItems, getOutfits, updateOutfit } from '@/lib/api'
import { Item, OutfitWithItems } from '@/lib/supabase'
import OutfitCollage from '@/components/OutfitCollage'
import { Heart, PencilSimple, X } from '@phosphor-icons/react'
import FastImage from '@/components/FastImage'
import { CATEGORIES, SEASONS, STYLES } from '@/lib/taxonomy'
import { moscowDate } from '@/lib/date'

export default function OutfitsPage() {
  const [outfits, setOutfits] = useState<OutfitWithItems[]>([])
  const [allItems, setAllItems] = useState<Item[]>([])
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [occasion, setOccasion] = useState('')
  const [notes, setNotes] = useState('')
  const [plannedFor, setPlannedFor] = useState('')
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [role, setRole] = useState<'owner' | 'partner'>('owner')
  const [authorName, setAuthorName] = useState('')
  const [partnerMessage, setPartnerMessage] = useState('')
  const [propose, setPropose] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [openedOutfit, setOpenedOutfit] = useState<OutfitWithItems | null>(null)
  const [itemQuery, setItemQuery] = useState('')
  const [itemCategory, setItemCategory] = useState('')
  const [itemSeason, setItemSeason] = useState('')
  const [itemStyle, setItemStyle] = useState('')

  async function loadData() {
    const [outfitsData, itemsData] = await Promise.all([getOutfits(), getItems()])
    const today = moscowDate()
    const normalized = outfitsData.map((outfit) => outfit.planned_for && outfit.planned_for < today ? { ...outfit, planned_for: null } : outfit)
    setOutfits(normalized)
    await Promise.all(outfitsData.filter((outfit) => outfit.planned_for && outfit.planned_for < today).map((outfit) => updateOutfit(outfit.id, { planned_for: null })))
    setAllItems(itemsData)
  }

  useEffect(() => {
    fetch('/api/auth/telegram').then((response) => response.json()).then((session) => setRole(session.role || 'owner')).catch(() => undefined)
    Promise.all([getOutfits(), getItems()])
      .then(([outfitsData, itemsData]) => {
        const today = moscowDate()
        setOutfits(outfitsData.map((outfit) => outfit.planned_for && outfit.planned_for < today ? { ...outfit, planned_for: null } : outfit))
        void Promise.all(outfitsData.filter((outfit) => outfit.planned_for && outfit.planned_for < today).map((outfit) => updateOutfit(outfit.id, { planned_for: null })))
        setAllItems(itemsData)
      })
      .catch(() => alert('Не удалось загрузить образы'))
      .finally(() => setLoading(false))
  }, [])

  const selectedItems = allItems.filter((item) => selectedItemIds.includes(item.id))
  const visibleOutfits = outfits.filter((outfit) => outfit.rating == null || outfit.rating >= 3)
  const selectableItems = allItems.filter((item) => {
    if (item.availability && item.availability !== 'available') return false
    if (itemCategory && item.category !== itemCategory) return false
    if (itemSeason && item.season !== itemSeason) return false
    if (itemStyle && item.style !== itemStyle) return false
    const query = itemQuery.trim().toLowerCase()
    return !query || `${item.custom_name || ''} ${item.description || ''} ${item.subcategory || ''} ${item.category}`.toLowerCase().includes(query)
  })
  const formDirty = Boolean(editingId && (name || occasion || notes || selectedItemIds.length))

  function closeForm() {
    if (formDirty && !confirm('Закрыть без сохранения изменений?')) return
    setShowForm(false); setPropose(false); setEditingId(null); setSelectedItemIds([]); setName(''); setOccasion(''); setNotes(''); setPlannedFor('')
  }

  function toggleItem(id: string) {
    const item = allItems.find((candidate) => candidate.id === id)
    if (!item) return
    setSelectedItemIds((current) => {
      if (current.includes(id)) return current.filter((itemId) => itemId !== id)
      const sameCategory = current.find((itemId) => allItems.find((candidate) => candidate.id === itemId)?.category === item.category)
      return sameCategory ? current.map((itemId) => itemId === sameCategory ? id : itemId) : [...current, id]
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (selectedItemIds.length < 2) return
    setSaving(true)
    try {
      const saved = editingId
        ? await editOutfit(editingId, { name, occasion: occasion.trim() || null, notes: notes.trim() || null, itemIds: selectedItemIds })
        : await createOutfit({ name, occasion: occasion.trim() || null, notes: notes.trim() || null, planned_for: plannedFor || null, suggested_by_name: propose ? authorName.trim() : null, partner_message: propose ? partnerMessage.trim() || null : null }, selectedItemIds, propose)
      if (saved.notification_warning) alert(saved.notification_warning)
      setName('')
      setOccasion('')
      setNotes('')
      setPlannedFor('')
      setPartnerMessage('')
      setPropose(false)
      setEditingId(null)
      setSelectedItemIds([])
      setShowForm(false)
      await loadData()
    } catch {
      alert('Не удалось сохранить образ')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Удалить этот образ?')) return
    await deleteOutfit(id)
    setOutfits((current) => current.filter((outfit) => outfit.id !== id))
  }

  async function handleFavorite(outfit: OutfitWithItems) {
    const updated = await updateOutfit(outfit.id, { is_favorite: !outfit.is_favorite })
    setOutfits((current) => current.map((candidate) => candidate.id === outfit.id ? { ...candidate, ...updated } : candidate))
  }

  async function handlePlan(outfit: OutfitWithItems, planned_for: string) {
    const updated = await updateOutfit(outfit.id, { planned_for: planned_for || null })
    setOutfits((current) => current.map((candidate) => candidate.id === outfit.id ? { ...candidate, ...updated } : candidate))
  }

  async function handleProposal(outfit: OutfitWithItems, proposal_status: 'accepted' | 'declined' | 'will_wear') {
    const owner_reaction = proposal_status === 'accepted' ? 'Нравится 🤍' : proposal_status === 'will_wear' ? 'Надену ✨' : 'Не в этот раз'
    const updated = await updateOutfit(outfit.id, { proposal_status, owner_reaction })
    if (updated.notification_warning) alert(updated.notification_warning)
    setOutfits((current) => current.map((candidate) => candidate.id === outfit.id ? { ...candidate, ...updated } : candidate))
  }

  function startEdit(outfit: OutfitWithItems) {
    setEditingId(outfit.id); setName(outfit.name); setOccasion(outfit.occasion || ''); setNotes(outfit.notes || ''); setSelectedItemIds(outfit.items.map((item) => item.id)); setShowForm(true); window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <main className="min-h-screen bg-[var(--color-bg)] text-[var(--color-fg)]">
      <div className="mx-auto max-w-5xl px-4 pb-32 pt-[max(24px,env(safe-area-inset-top))] sm:px-6">
        <header className="mb-7 flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#6f6a61]">Мои сочетания</p>
            <h1 className="text-4xl font-bold leading-none tracking-[-0.04em]">Образы</h1>
            <p className="mt-2 text-sm text-[#6f6a61]">{loading ? 'Загружаем…' : `${visibleOutfits.length} сохранено`}</p>
          </div>
          <button onClick={() => showForm ? closeForm() : setShowForm(true)} className="shrink-0 rounded-full bg-[var(--color-ai)] px-4 py-3 text-sm font-medium text-white shadow-sm active:scale-95">
            {showForm ? 'Закрыть' : '+ Собрать'}
          </button>
        </header>

        {showForm && (
          <form onSubmit={handleSubmit} className="mb-8 rounded-[24px] bg-[#faf8f4] p-4 shadow-[0_8px_30px_rgba(41,37,31,0.08)] sm:p-6">
            {editingId && <div className="sticky top-0 z-20 -mx-4 -mt-4 mb-4 flex items-center justify-between border-b border-[#ddd7cc] bg-[#faf8f4]/95 px-4 py-3 backdrop-blur"><button type="button" onClick={closeForm} className="text-sm font-medium">Отмена</button><button type="submit" disabled={saving || selectedItemIds.length < 2} className="rounded-lg bg-[var(--color-ai)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-35">Сохранить</button></div>}
            <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-[104px_minmax(0,1fr)]">
              <div className="overflow-hidden rounded-2xl bg-[#ece7de]">
                {selectedItems.length ? <OutfitCollage items={selectedItems} /> : <div className="flex aspect-square items-center justify-center px-3 text-center text-xs text-[#6f6a61]">Выберите вещи</div>}
              </div>
              <div className="min-w-0 space-y-2">
                <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder="Название образа" className="w-full rounded-xl border border-[#ddd7cc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#65786d]" />
                <input value={occasion} onChange={(e) => setOccasion(e.target.value)} maxLength={100} placeholder="Куда пойдёте?" className="w-full rounded-xl border border-[#ddd7cc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#65786d]" />
                <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Записка к образу" className="w-full rounded-xl border border-[#ddd7cc] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#65786d]" />
                {!editingId && <label className="block text-xs font-medium text-[#686258]">Дата для календаря<input type="date" min={moscowDate()} value={plannedFor} onChange={(event) => setPlannedFor(event.target.value)} className="mt-1 block w-full min-w-0 rounded-xl border border-[#ddd7cc] bg-white px-3 py-2.5 text-sm" /></label>}
                {role === 'partner' && !editingId && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={propose} onChange={(event) => setPropose(event.target.checked)} />Предложить ей этот образ</label>}
                {role === 'partner' && !editingId && propose && <><input value={authorName} onChange={(e) => setAuthorName(e.target.value)} required maxLength={60} placeholder="Твоё имя" className="w-full rounded-xl border border-[#ddd7cc] bg-white px-3 py-2.5 text-sm" /><input value={partnerMessage} onChange={(e) => setPartnerMessage(e.target.value)} maxLength={300} placeholder="Короткое сообщение" className="w-full rounded-xl border border-[#ddd7cc] bg-white px-3 py-2.5 text-sm" /></>}
                <p className="text-xs text-[#6f6a61]">Выбрано: {selectedItems.length}</p>
              </div>
            </div>

            <h2 className="mb-3 text-sm font-semibold">Выберите вещи</h2>
            <div className="mb-3 space-y-2"><input value={itemQuery} onChange={(event) => setItemQuery(event.target.value)} placeholder="Поиск по гардеробу" className="w-full rounded-xl border border-[#ddd7cc] bg-white px-3 py-2.5 text-sm" /><div className="grid grid-cols-1 gap-2 sm:grid-cols-3"><select value={itemCategory} onChange={(event) => setItemCategory(event.target.value)} className="min-w-0 rounded-xl border border-[#ddd7cc] bg-white px-2 py-2 text-xs"><option value="">Категория</option>{CATEGORIES.map((value) => <option key={value}>{value}</option>)}</select><select value={itemSeason} onChange={(event) => setItemSeason(event.target.value)} className="min-w-0 rounded-xl border border-[#ddd7cc] bg-white px-2 py-2 text-xs"><option value="">Сезон</option>{SEASONS.map((value) => <option key={value}>{value}</option>)}</select><select value={itemStyle} onChange={(event) => setItemStyle(event.target.value)} className="min-w-0 rounded-xl border border-[#ddd7cc] bg-white px-2 py-2 text-xs"><option value="">Стиль</option>{STYLES.map((value) => <option key={value}>{value}</option>)}</select></div></div>
            <div className="grid max-h-[420px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-5">
              {selectableItems.map((item) => {
                const selected = selectedItemIds.includes(item.id)
                return (
                  <button type="button" key={item.id} onClick={() => toggleItem(item.id)} className={`relative overflow-hidden rounded-2xl border-2 bg-[#ece7de] transition ${selected ? 'border-[#26372f]' : 'border-transparent'}`} aria-pressed={selected}>
                    {item.photo_url && <FastImage src={item.photo_url} alt={item.description || item.category} className="aspect-square w-full object-cover" />}
                    <span className="block truncate bg-white/90 px-2 py-2 text-left text-[10px] font-medium">{item.description || item.category}</span>
                    {selected && <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#26372f] text-xs text-white">✓</span>}
                  </button>
                )
              })}
            </div>

            {!editingId && <button type="submit" disabled={saving || selectedItemIds.length < 2} className="mt-5 w-full rounded-xl bg-[#26372f] px-4 py-3.5 font-semibold text-white disabled:opacity-35">
              {saving ? 'Сохраняем…' : selectedItemIds.length < 2 ? 'Выберите минимум 2 вещи' : editingId ? 'Сохранить изменения' : propose ? 'Предложить образ' : 'Сохранить образ'}
            </button>}
          </form>
        )}

        {loading ? (
          <div className="grid grid-cols-2 gap-4"><div className="aspect-[4/5] animate-pulse rounded-[24px] bg-[#e6e1d8]" /><div className="aspect-[4/5] animate-pulse rounded-[24px] bg-[#e6e1d8]" /></div>
        ) : visibleOutfits.length ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
            {visibleOutfits.map((outfit) => (
              <article key={outfit.id} className="overflow-hidden rounded-[24px] bg-[#faf8f4] shadow-[0_8px_24px_rgba(41,37,31,0.06)]">
                <OutfitCollage items={outfit.items} onExpand={() => setOpenedOutfit(outfit)} />
                <div className="p-3 sm:p-4">
                  <div className="min-w-0">
                    <div className="min-w-0"><h2 className="truncate font-semibold">{outfit.name}</h2><p className="mt-1 truncate text-xs text-[#6f6a61]">{outfit.suggested_by === 'partner' ? '💌 Предложение от любимого' : outfit.occasion || `${outfit.items.length} вещи`}</p></div>
                    <div className="mt-3 flex justify-end gap-3">
                      <button onClick={() => startEdit(outfit)} className="text-[#52635a]" aria-label="Изменить образ"><PencilSimple size={20} /></button>
                      <button onClick={() => handleFavorite(outfit)} className="text-[#6f1820]" aria-label={outfit.is_favorite ? 'Убрать из избранного' : 'Добавить в избранное'}><Heart size={20} weight={outfit.is_favorite ? 'fill' : 'regular'} aria-hidden /></button>
                      <button onClick={() => handleDelete(outfit.id)} className="text-[#6f1820]" aria-label="Удалить образ"><X size={20} aria-hidden /></button>
                    </div>
                  </div>
                  {outfit.notes && <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#6f6a61]">{outfit.notes}</p>}
                  {outfit.suggested_by === 'partner' && <div className="mt-3 rounded-xl bg-[#f3ede4] p-3 text-xs"><p className="font-semibold">От {outfit.suggested_by_name || 'любимого'}</p>{outfit.partner_message && <p className="mt-1 text-[#6f6a61]">{outfit.partner_message}</p>}{role === 'owner' && outfit.proposal_status === 'pending' ? <div className="mt-3 flex flex-col gap-1 sm:grid sm:grid-cols-3"><button onClick={() => handleProposal(outfit, 'accepted')} className="rounded-lg bg-white px-2 py-2">Нравится</button><button onClick={() => handleProposal(outfit, 'will_wear')} className="rounded-lg bg-[var(--color-ai)] px-2 py-2 text-white">Надену</button><button onClick={() => handleProposal(outfit, 'declined')} className="rounded-lg bg-white px-2 py-2">Не сейчас</button></div> : <p className="mt-2 font-medium">{outfit.owner_reaction || (outfit.proposal_status === 'pending' ? 'Ждёт ответа' : '')}</p>}</div>}
                  <label className="mt-3 block text-[10px] font-semibold uppercase tracking-wide text-[#6f6a61]">
                    Запланировать
                    <input type="date" min={moscowDate()} value={outfit.planned_for || ''} onChange={(event) => handlePlan(outfit, event.target.value)} className="mt-1 block w-full min-w-0 rounded-lg border border-[#ddd7cc] bg-white px-2 py-2 text-xs font-normal normal-case tracking-normal" />
                  </label>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-[24px] border border-[#ded8cd] bg-[#faf8f4] px-6 py-14 text-center text-sm text-[#6f6a61]">Соберите первый образ из вещей гардероба</div>
        )}
      </div>
      {openedOutfit && <div className="fixed inset-0 z-50 flex items-end bg-black/45 p-3 sm:items-center sm:justify-center" onClick={() => setOpenedOutfit(null)}><section className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-[28px] bg-[var(--color-surface)] p-5" onClick={(event) => event.stopPropagation()}><div className="mb-4 flex items-center justify-between gap-3"><h2 className="truncate text-xl font-bold">{openedOutfit.name}</h2><button type="button" onClick={() => setOpenedOutfit(null)} className="h-10 w-10 shrink-0 rounded-full bg-[#eee9df] text-xl" aria-label="Закрыть">×</button></div><div className="grid grid-cols-2 gap-3">{openedOutfit.items.map((item) => <div key={item.id} className="overflow-hidden rounded-2xl bg-white">{item.photo_url && <FastImage src={item.photo_url} alt={item.custom_name || item.category} className="aspect-square w-full object-cover" />}<p className="p-3 text-sm font-semibold">{item.custom_name || item.description || item.subcategory || item.category}</p></div>)}</div></section></div>}
    </main>
  )
}
