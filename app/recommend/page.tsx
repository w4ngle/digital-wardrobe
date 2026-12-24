'use client'

import { useEffect, useRef, useState } from 'react'
import { createOutfit, getItems, getOutfits, updateItem } from '@/lib/api'
import { Item, OutfitWithItems } from '@/lib/supabase'
import { OCCASIONS, OCCASION_DESCRIPTIONS, WEATHER, WEATHER_DESCRIPTIONS, Occasion, OutfitRecommendation, Weather, recommendOutfits, replaceOutfitItem, learnFeatureWeights, explicitOutfitScore, isCompleteOutfit } from '@/lib/recommendations'
import FastImage from '@/components/FastImage'
import { STYLES } from '@/lib/taxonomy'
import { ArrowsClockwise, Lock, LockOpen } from '@phosphor-icons/react'
import { moscowDate } from '@/lib/date'

function Choice<T extends string>({ values, value, onChange }: { values: readonly T[], value: T, onChange: (value: T) => void }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0">
      {values.map((option) => (
        <button type="button" key={option} onClick={() => onChange(option)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${value === option ? 'bg-[#26372f] text-white' : 'border border-[#ddd7cc] bg-white text-[#686258]'}`}>
          {option}
        </button>
      ))}
    </div>
  )
}

export default function RecommendPage() {
  const [items, setItems] = useState<Item[]>([])
  const [ratedOutfits, setRatedOutfits] = useState<OutfitWithItems[]>([])
  const [occasion, setOccasion] = useState<Occasion>('На каждый день')
  const [weather, setWeather] = useState<Weather>('Прохладно')
  const [style, setStyle] = useState<string>('Повседневный')
  const [requiredItemId, setRequiredItemId] = useState('')
  const [rediscover, setRediscover] = useState(false)
  const [results, setResults] = useState<OutfitRecommendation[]>([])
  const [loading, setLoading] = useState(true)
  const [saved, setSaved] = useState<number | null>(null)
  const [saveDate, setSaveDate] = useState('')
  const [savingIndex, setSavingIndex] = useState<number | null>(null)
  const [locked, setLocked] = useState<Record<number, string[]>>({})
  const [rated, setRated] = useState<Record<number, 1 | 2 | 3 | 4 | 5>>({})
  const [ratingPending, setRatingPending] = useState<number | null>(null)
  const ratingInFlight = useRef(new Set<number>())
  const generationCount = useRef(0)
  const [scored, setScored] = useState<Record<number, number>>({})
  const [scoreSaved, setScoreSaved] = useState<Record<number, boolean>>({})
  const [dislikeIndex, setDislikeIndex] = useState<number | null>(null)
  const [dislikeReasons, setDislikeReasons] = useState<string[]>([])
  const [dislikeScore, setDislikeScore] = useState<number | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiUsed, setAiUsed] = useState(false)

  useEffect(() => {
    Promise.all([getItems(), getOutfits()]).then(([loadedItems, loadedOutfits]) => {
      setItems(loadedItems)
      setRatedOutfits(loadedOutfits.filter((outfit) => outfit.rating != null).slice(0, 5))
      const params = new URLSearchParams(window.location.search)
      if (WEATHER.includes(params.get('weather') as Weather)) setWeather(params.get('weather') as Weather)
    }).catch(() => alert('Не удалось загрузить гардероб')).finally(() => setLoading(false))
  }, [])

  const preferences = ratedOutfits.reduce<{ itemScores: Record<string, number>, rejectedCombos: string[][], featureWeights: Record<string, number> }>((learned, outfit) => {
    if (outfit.rating != null && outfit.rating >= 4) {
      const score = explicitOutfitScore(outfit.feedback_reasons || [])
      const bonus = score === null ? 2 : Math.max(0, score - 3)
      outfit.items.forEach((item) => { learned.itemScores[item.id] = (learned.itemScores[item.id] || 0) + bonus })
    }
    if (outfit.rating != null && outfit.rating <= 2) learned.rejectedCombos.push(outfit.items.map((item) => item.id))
    if (outfit.rating) learned.featureWeights = learnFeatureWeights(learned.featureWeights, outfit.rating, outfit.feedback_reasons || [])
    return learned
  }, { itemScores: {}, rejectedCombos: [], featureWeights: {} })

  async function handleAiRecommend() {
    setAiLoading(true)
    setAiUsed(false)
    setSaved(null); setLocked({}); setRated({}); setScored({}); setDislikeIndex(null); setDislikeScore(null)
    const ranked = recommendOutfits(items, { occasion, weather, style, requiredItemId: requiredItemId || undefined, rediscover }, 12, preferences)
    const offset = ranked.length ? generationCount.current++ % ranked.length : 0
    const local = ranked.length ? [...ranked.slice(offset), ...ranked.slice(0, offset)].slice(0, 3) : []
    setResults(local)
    setAiUsed(false)
    setAiLoading(false)
  }

  function toggleLock(index: number, itemId: string) {
    setLocked((current) => ({ ...current, [index]: current[index]?.includes(itemId) ? current[index].filter((id) => id !== itemId) : [...(current[index] || []), itemId] }))
  }

  function handleReplace(index: number, itemId: string) {
    if (locked[index]?.includes(itemId)) return
    setRated((current) => { const next = { ...current }; delete next[index]; return next })
    setScored((current) => { const next = { ...current }; delete next[index]; return next })
    setSaved((current) => current === index ? null : current)
    setResults((current) => current.map((result, resultIndex) => resultIndex === index
      ? replaceOutfitItem(items, result, itemId, { occasion, weather, style, requiredItemId: requiredItemId || undefined, rediscover }, preferences)
      : result))
  }

  function refreshUnlocked(index: number) {
    setRated((current) => { const next = { ...current }; delete next[index]; return next })
    setScored((current) => { const next = { ...current }; delete next[index]; return next })
    setSaved((current) => current === index ? null : current)
    setResults((current) => current.map((result, resultIndex) => {
      if (resultIndex !== index) return result
      const request = { occasion, weather, style, requiredItemId: requiredItemId || undefined, rediscover }
      const lockedIds = new Set(locked[index] || [])
      const alternatives = recommendOutfits(items, request, 24, preferences)
        .filter((candidate) => isCompleteOutfit(candidate.items))
        .filter((candidate) => [...lockedIds].every((id) => candidate.items.some((item) => item.id === id)))
        .filter((candidate) => candidate.items.map((item) => item.id).sort().join(':') !== result.items.map((item) => item.id).sort().join(':'))
      return alternatives[0] || result
    }))
  }

  async function snoozeItem(item: Item) {
    const date = new Date(`${moscowDate()}T12:00:00+03:00`); date.setDate(date.getDate() + 3)
    const snoozedUntil = moscowDate(date)
    try {
      await updateItem(item.id, { snoozed_until: snoozedUntil })
      const available = items.map((candidate) => candidate.id === item.id ? { ...candidate, snoozed_until: snoozedUntil } : candidate)
      setItems(available)
      if (requiredItemId === item.id) setRequiredItemId('')
      setResults((current) => current.map((result) => result.items.some((candidate) => candidate.id === item.id)
        ? replaceOutfitItem(available, result, item.id, { occasion, weather, style, requiredItemId: requiredItemId === item.id ? undefined : requiredItemId || undefined, rediscover }, preferences)
        : result).filter((result) => !result.items.some((candidate) => candidate.id === item.id)))
      setRated({}); setScored({}); setSaved(null)
    } catch { alert('Не удалось отложить вещь') }
  }

  async function handleRate(result: OutfitRecommendation, index: number, rating: 1 | 2 | 3 | 4 | 5, feedbackReasons?: string[]) {
    if (ratingInFlight.current.has(index) || rated[index]) return false
    ratingInFlight.current.add(index)
    setRatingPending(index)
    try {
      const key = result.items.map((item) => item.id).sort().join(':')
      const existing = ratedOutfits.find((candidate) => candidate.items.map((item) => item.id).sort().join(':') === key)
      let outfit: OutfitWithItems
      if (existing) {
        const response = await fetch(`/api/outfits/${existing.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rating, feedback_reasons: feedbackReasons || [] }),
        })
        if (!response.ok) throw new Error('Rating was not saved')
        outfit = { ...existing, ...await response.json(), items: existing.items }
      } else {
        outfit = await createOutfit({ name: `${occasion} · ${style}`, occasion, notes: result.reason, rating, feedback_reasons: feedbackReasons || [] }, result.items.map((item) => item.id))
      }
      setRated((current) => ({ ...current, [index]: rating }))
      setRatedOutfits((current) => current.some((candidate) => candidate.id === outfit.id)
        ? current.map((candidate) => candidate.id === outfit.id ? outfit : candidate)
        : [outfit, ...current].slice(0, 5))
      setDislikeIndex(null)
      setDislikeReasons([])
      setDislikeScore(null)
      return true
    } catch {
      alert('Не удалось сохранить оценку')
      return false
    } finally {
      ratingInFlight.current.delete(index)
      setRatingPending(null)
    }
  }

  async function handleScore(result: OutfitRecommendation, index: number, score: number) {
    if (rated[index]) return
    if (score <= 2) {
      setDislikeIndex(index)
      setDislikeScore(score)
      setDislikeReasons([])
      return
    }
    if (await handleRate(result, index, score as 1 | 2 | 3 | 4 | 5, [`Оценка: ${score}`])) {
      setScored((current) => ({ ...current, [index]: score }))
      setScoreSaved((current) => ({ ...current, [index]: true }))
    }
  }

  async function submitLowScore(result: OutfitRecommendation, index: number) {
    if (!dislikeScore) return
    if (await handleRate(result, index, dislikeScore as 1 | 2, [`Оценка: ${dislikeScore}`, ...dislikeReasons])) {
      setScored((current) => ({ ...current, [index]: dislikeScore }))
      setScoreSaved((current) => ({ ...current, [index]: true }))
    }
  }

  async function handleSave(result: OutfitRecommendation, index: number) {
    if (savingIndex !== null) return
    setSavingIndex(index)
    try {
      await createOutfit({ name: `${occasion} · ${style}`, occasion, notes: result.reason, planned_for: saveDate || null }, result.items.map((item) => item.id))
      setSaved(index)
    } catch {
      alert('Не удалось сохранить образ')
    } finally {
      setSavingIndex(null)
    }
  }

  return (
    <main className="min-h-screen bg-[var(--color-bg)] text-[var(--color-fg)]">
      <div className="mx-auto max-w-3xl px-4 pb-32 pt-[max(24px,env(safe-area-inset-top))] sm:px-6">
        <header className="mb-7">
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#6f6a61]">Личный стилист</p>
          <h1 className="text-4xl font-bold leading-none tracking-[-0.04em]">Что надеть?</h1>
          <p className="mt-2 text-sm text-[#6f6a61]">Подберём сочетание по погоде, стилю и поводу</p>
        </header>

        <section className="space-y-5 rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-4 sm:p-6">
          <div><h2 className="mb-3 text-sm font-semibold">Куда</h2><Choice values={OCCASIONS} value={occasion} onChange={setOccasion} /><p className="mt-2 text-xs leading-5 text-[#6f6a61]">{OCCASION_DESCRIPTIONS[occasion]}</p></div>
          <div><h2 className="mb-3 text-sm font-semibold">Погода</h2><Choice values={WEATHER} value={weather} onChange={setWeather} /><p className="mt-2 text-xs leading-5 text-[#6f6a61]">{WEATHER_DESCRIPTIONS[weather]}</p></div>
          <div><h2 className="mb-3 text-sm font-semibold">Настроение</h2><Choice values={STYLES} value={style} onChange={setStyle} /></div>
          <label className="block text-sm font-semibold">Собрать с конкретной вещью<select value={requiredItemId} onChange={(event) => setRequiredItemId(event.target.value)} className="mt-2 w-full rounded-xl border border-[#ddd7cc] bg-white px-3 py-3 font-normal"><option value="">Не важно</option>{items.filter((item) => !item.availability || item.availability === 'available').map((item) => <option key={item.id} value={item.id}>{item.custom_name || item.description || `${item.subcategory || item.category} · ${item.color}`}</option>)}</select></label>
          <label className="flex items-center gap-3 rounded-2xl bg-[#f3ede4] p-3 text-sm font-medium"><input type="checkbox" checked={rediscover} onChange={(event) => setRediscover(event.target.checked)} className="h-5 w-5" />Добавить вещи, которые давно не носились</label>
          <button type="button" disabled={loading || aiLoading || items.length < 2} onClick={handleAiRecommend} className="w-full rounded-full bg-[var(--color-ai)] px-4 py-3.5 font-semibold text-white disabled:opacity-35">{loading ? 'Загружаем гардероб…' : aiLoading ? 'Подбираем…' : 'Показать варианты'}</button>
          {aiUsed && <p className="text-center text-xs text-[#65786d]">Первый вариант подобран AI и проверен правилами гардероба</p>}
        </section>

        {!results.length && !loading && (
          <div className="mt-6 rounded-[20px] border border-[#ded8cd] px-5 py-8 text-center text-sm text-[#6f6a61]">
            {items.length < 2 ? 'Добавьте хотя бы две вещи в гардероб' : 'Выберите параметры — мы предложим до трёх вариантов'}
          </div>
        )}

        <div className="mt-7 grid gap-5 sm:grid-cols-2">
          {results.map((result, index) => (
            <article key={result.items.map((item) => item.id).join(':')} className="overflow-hidden rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] shadow-[0_8px_24px_rgba(41,37,31,0.06)]">
              <div className="grid grid-cols-2 gap-px bg-[#e8e2d8]">
                {result.items.map((item) => {
                  const isLocked = locked[index]?.includes(item.id)
                  return <div key={item.id} className="relative aspect-square overflow-hidden bg-[#ece7de]">
                    {item.photo_url && <FastImage src={item.photo_url} alt={item.description || item.category} className="h-full w-full object-cover" />}
                    <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 rounded-full bg-white/90 p-1 pl-2 shadow-sm backdrop-blur">
                      <span className="truncate text-[9px] font-semibold">{item.category}</span>
                      <div className="flex shrink-0">
                        <button type="button" onClick={() => handleReplace(index, item.id)} disabled={isLocked} className="p-1 disabled:opacity-30" aria-label="Заменить вещь"><ArrowsClockwise size={15} /></button>
                        <button type="button" onClick={() => snoozeItem(item)} className="p-1 text-[#8a645a]" aria-label="Не предлагать вещь три дня">×</button>
                        <button type="button" onClick={() => toggleLock(index, item.id)} className="p-1" aria-label={isLocked ? 'Открепить вещь' : 'Закрепить вещь'}>{isLocked ? <Lock size={15} weight="fill" /> : <LockOpen size={15} />}</button>
                      </div>
                    </div>
                  </div>
                })}
              </div>
              <div className="p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#65786d]">Вариант {index + 1}</p>
                <h2 className="mt-2 text-xl font-bold tracking-[-0.02em] text-[var(--color-fg)]">{style} образ</h2>
                <p className="mt-1 text-sm leading-6 text-[#6f6a61]">{result.reason}</p>
                <button type="button" onClick={() => refreshUnlocked(index)} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#d8d1c6] bg-white px-4 py-3 text-sm font-semibold text-[#3f4f46]"><ArrowsClockwise size={17} />Обновить вещи</button>
                <label className="mt-4 block text-xs font-medium text-[#686258]">Дата для календаря
                  <input type="date" min={moscowDate()} value={saveDate} onChange={(event) => setSaveDate(event.target.value)} className="mt-1 block w-full min-w-0 rounded-xl border border-[#d8d1c6] bg-white px-3 py-3 text-sm font-normal" />
                </label>
                <button type="button" onClick={() => handleSave(result, index)} disabled={saved === index || savingIndex !== null} className="mt-2 w-full rounded-xl bg-[#ece7dd] px-4 py-3 text-sm font-semibold text-[#3f4f46] disabled:opacity-50">
                  {saved === index ? '✓ Сохранено' : savingIndex === index ? 'Сохраняем…' : saveDate ? 'Сохранить в календарь' : 'Сохранить образ'}
                </button>
                <div className="mt-4 rounded-2xl bg-[#f3ede4] p-3">
                  <p className="mb-2 text-center text-xs font-semibold text-[#686258]">Оценить образ для будущих подборок</p>
                  <div className="flex justify-center gap-1" aria-label="Оценка образа от 1 до 5">
                    {[1, 2, 3, 4, 5].map((score) => <button key={score} type="button" onClick={() => void handleScore(result, index, score)} disabled={Boolean(rated[index]) || ratingPending === index} className={`text-2xl leading-none transition-transform active:scale-90 disabled:opacity-70 ${scored[index] && score <= scored[index] ? 'text-[#b27a2d]' : 'text-[#cfc5b7]'}`} aria-label={`Оценить на ${score}`}>★</button>)}
                  </div>
                  {scoreSaved[index] && <p className="mt-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--color-ai)]" role="status"><span aria-hidden>✓</span> Оценка сохранена</p>}
                </div>
                {dislikeIndex === index && <div className="mt-3 rounded-2xl bg-[#f3ede4] p-3"><p className="mb-2 text-xs font-semibold">Что не подошло? Можно выбрать причину</p><div className="flex flex-wrap gap-2">{['Не нравится сочетание', 'Не по погоде', 'Не по случаю', 'Неудобно', 'Не хочу эту вещь сегодня'].map((reason) => <button type="button" key={reason} onClick={() => setDislikeReasons((current) => current.includes(reason) ? current.filter((value) => value !== reason) : [...current, reason])} className={`rounded-full px-3 py-2 text-[11px] ${dislikeReasons.includes(reason) ? 'bg-[#6f1820] text-white' : 'bg-white text-[#686258]'}`}>{reason}</button>)}</div><button type="button" onClick={() => void submitLowScore(result, index)} disabled={ratingPending === index} className="mt-3 w-full rounded-xl bg-[#6f1820] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{ratingPending === index ? 'Сохраняем…' : 'Сохранить оценку'}</button></div>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  )
}
