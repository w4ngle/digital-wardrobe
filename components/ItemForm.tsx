'use client'

import { useEffect, useState } from 'react'
import { uploadPhoto } from '@/lib/api'
import { CATEGORIES, FITS, LAYER_ROLES, LENGTHS, PATTERNS, SEASONS, STYLES, SUBCATEGORIES, supportsFit, supportsLength, supportsSeason, supportsWarmth } from '@/lib/taxonomy'
import { Camera, ImageSquare } from '@phosphor-icons/react'
import { removeImageBackground } from '@/lib/background-removal'
import { compressImage } from '@/lib/client-image'
import FastImage from '@/components/FastImage'

type ItemFormProps = {
  onSubmit: (item: {
    category: string
    color: string
    season: string
    style: string
    description: string
    warmth?: number
    formality: number
    photo_url: string | null
    ai_meta: Record<string, unknown> | null
    subcategory: string | null
    custom_name: string | null
    fit: string | null
    length: string | null
    pattern: string | null
    layer_role: string | null
    comfort: number
    confidence: number
    needs_underlayer: boolean
    rain_safe: boolean
  }) => Promise<void>
  onCancel?: () => void
}

export default function ItemForm({ onSubmit, onCancel }: ItemFormProps) {
  const [category, setCategory] = useState('')
  const [color, setColor] = useState('')
  const [season, setSeason] = useState('')
  const [style, setStyle] = useState('')
  const [description, setDescription] = useState('')
  const [subcategory, setSubcategory] = useState('')
  const [customName, setCustomName] = useState('')
  const [fit, setFit] = useState('Обычная')
  const [length, setLength] = useState('')
  const [pattern, setPattern] = useState('Однотонная')
  const [layerRole, setLayerRole] = useState('Базовый слой')
  const [comfort, setComfort] = useState(3)
  const [confidence, setConfidence] = useState(3)
  const [needsUnderlayer, setNeedsUnderlayer] = useState(false)
  const [rainSafe, setRainSafe] = useState(false)
  const [trainingSuitable, setTrainingSuitable] = useState(false)
  const [frostSuitable, setFrostSuitable] = useState(false)
  const [warmth, setWarmth] = useState(3)
  const [formality, setFormality] = useState(3)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [removingBackground, setRemovingBackground] = useState(false)
  const [backgroundProgress, setBackgroundProgress] = useState(0)
  const [analyzing, setAnalyzing] = useState(false)
  const [aiMeta, setAiMeta] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState('')
  const [processingPhoto, setProcessingPhoto] = useState(false)
  const busy = loading || processingPhoto || removingBackground || analyzing

  useEffect(() => () => {
    if (photoPreview?.startsWith('blob:')) URL.revokeObjectURL(photoPreview)
  }, [photoPreview])

  const handleRemoveBackground = async () => {
    if (!photoFile || busy) return
    setError('')
    setRemovingBackground(true)
    try {
      const processed = await removeImageBackground(photoFile, setBackgroundProgress)
      setPhotoFile(processed)
      setPhotoPreview(URL.createObjectURL(processed))
    } catch (error) {
      console.error('Ошибка удаления фона:', error)
      setError('Не удалось убрать фон. Можно сохранить исходное фото.')
    } finally {
      setRemovingBackground(false)
      setBackgroundProgress(0)
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setError('')
      setProcessingPhoto(true)
      try {
        const compressed = await compressImage(file)
        setPhotoFile(compressed)
        setPhotoPreview(URL.createObjectURL(compressed))
      } catch (error) {
        console.error('Ошибка обработки фото:', error)
        setPhotoFile(file)
        setPhotoPreview(URL.createObjectURL(file))
        setError('Не удалось уменьшить фото. Будет использован оригинал.')
      } finally {
        setProcessingPhoto(false)
        e.target.value = ''
      }
    }
  }

  const handleAnalyzePhoto = async () => {
    if (!photoFile || busy) return
    setError('')
    setAnalyzing(true)
    try {
      const imageUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = reject
        reader.readAsDataURL(photoFile)
      })
      const response = await fetch('/api/analyze-photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imageUrl }), signal: AbortSignal.timeout(25_000) })
      if (!response.ok) throw new Error('analysis')
      const result = await response.json()
      if (!CATEGORIES.includes(result.category) || typeof result.color !== 'string' || !STYLES.includes(result.style)) throw new Error('invalid analysis')
      setCategory(result.category); setSubcategory(''); setColor(result.color); setSeason(SEASONS.includes(result.season) ? result.season : ''); setStyle(result.style)
      setLayerRole(result.category === 'Верхняя одежда' ? 'Верхняя одежда' : ['Платье', 'Комплект', 'Купальник', 'Домашняя одежда'].includes(result.category) ? 'Самостоятельная вещь' : 'Базовый слой')
      if (Number.isInteger(result.warmth) && result.warmth >= 1 && result.warmth <= 5) setWarmth(result.warmth)
      if (Number.isInteger(result.formality) && result.formality >= 1 && result.formality <= 5) setFormality(result.formality)
      if (typeof result.description === 'string') setDescription(result.description)
      setAiMeta(result._meta || null)
    } catch {
      setError('Не удалось распознать вещь. Заполните поля вручную.')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError('')
    setLoading(true)
    try {
      let photoUrl = null
      if (photoFile) {
        photoUrl = await uploadPhoto(photoFile)
      }
      await onSubmit({
        category,
        color,
        season: supportsSeason(category) ? season : 'Всесезонное',
        style,
        description,
        warmth: supportsWarmth(category) && !Number.isNaN(warmth) ? warmth : undefined,
        formality,
        photo_url: photoUrl,
        ai_meta: { ...(aiMeta || {}), training_suitable: trainingSuitable || style === 'Спортивный', frost_suitable: frostSuitable },
        subcategory: subcategory || null,
        custom_name: customName.trim() || null,
        fit: supportsFit(category) ? fit : null,
        length: supportsLength(category, subcategory) ? length || null : null,
        pattern,
        layer_role: layerRole,
        comfort,
        confidence,
        needs_underlayer: needsUnderlayer,
        rain_safe: rainSafe,
      })
      // Сброс формы
      setCategory('')
      setColor('')
      setSeason('')
      setStyle('')
      setDescription('')
      setSubcategory('')
      setCustomName('')
      setFit('Обычная')
      setLength('')
      setPattern('Однотонная')
      setLayerRole('Базовый слой')
      setComfort(3)
      setConfidence(3)
      setNeedsUnderlayer(false)
      setRainSafe(false)
      setTrainingSuitable(false)
      setFrostSuitable(false)
      setWarmth(3)
      setFormality(3)
      setPhotoFile(null)
      setPhotoPreview(null)
      setAiMeta(null)
    } catch (error) {
      console.error('Ошибка при добавлении вещи:', error)
      setError('Не удалось добавить вещь. Проверьте соединение и попробуйте снова.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={busy} className="space-y-5 rounded-[24px] border border-[var(--color-line)] bg-[var(--color-surface)] p-5 sm:p-6">
      {error && <p role="alert" className="rounded-xl bg-[#f7e5e3] p-3 text-sm text-[#6f1820]">{error}</p>}
      <div>
        <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
          Фото
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--color-ai)] px-3 py-3 text-center text-sm font-semibold text-white active:scale-[0.98]">
            <Camera size={18} aria-hidden /> Сделать фото
            <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} disabled={busy} className="sr-only" />
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#cfc2b2] bg-[#f5ede2] px-3 py-3 text-center text-sm font-semibold text-[var(--color-ai)] active:scale-[0.98]">
            <ImageSquare size={18} aria-hidden /> Из галереи
            <input type="file" accept="image/*" onChange={handleFileChange} disabled={busy} className="sr-only" />
          </label>
        </div>
        {photoPreview && (
          <div className="mt-3 flex items-end gap-3">
          <div className="relative h-32 w-32 bg-[linear-gradient(45deg,#eee_25%,transparent_25%),linear-gradient(-45deg,#eee_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#eee_75%),linear-gradient(-45deg,transparent_75%,#eee_75%)] bg-[length:16px_16px]">
            <FastImage
              src={photoPreview}
              alt="Превью"
              className="h-full w-full rounded-xl border border-[var(--color-line)] object-cover"
            />
          </div>
          <button type="button" onClick={handleRemoveBackground} disabled={busy || !photoFile} className="rounded-xl border border-[#cfc2b2] bg-white px-3 py-2 text-sm font-semibold text-[var(--color-ai)] disabled:opacity-50">{removingBackground ? `Подготавливаю${backgroundProgress ? ` ${Math.round(backgroundProgress * 100)}%` : '…'}` : 'Убрать фон'}</button>
          </div>
        )}
        {photoPreview && <button type="button" onClick={() => { setPhotoFile(null); setPhotoPreview(null); setAiMeta(null); setError('') }} disabled={busy} className="mt-3 rounded-xl border border-[#cfc2b2] px-3 py-3 text-sm font-semibold text-[var(--color-ai)] disabled:opacity-50">Убрать фото</button>}
        {processingPhoto && <p role="status" className="mt-2 text-sm">Подготавливаю фото…</p>}
        {!photoPreview && <p className="mt-2 text-sm text-[#685f55]">Можно добавить вещь без фото и заполнить поля вручную.</p>}
        {photoFile && <button type="button" onClick={handleAnalyzePhoto} disabled={busy} className="mt-3 w-full rounded-xl bg-[#e5ece7] px-3 py-3 text-sm font-semibold text-[var(--color-ai)] disabled:opacity-50">{analyzing ? 'AI распознаёт вещь…' : 'Заполнить характеристики с AI'}</button>}
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
          Категория
        </label>
        <select
          value={category}
          onChange={(e) => {
            const next = e.target.value as keyof typeof SUBCATEGORIES
            setCategory(next)
            setSubcategory('')
            if (!supportsSeason(next)) setSeason('Всесезонное')
            setLayerRole(next === 'Верхняя одежда' ? 'Верхняя одежда' : ['Платье', 'Комплект', 'Купальник', 'Домашняя одежда'].includes(next) ? 'Самостоятельная вещь' : 'Базовый слой')
          }}
          required
          className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)]"
        >
          <option value="">Выберите категорию</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {category && <div><label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">Тип вещи</label><select value={subcategory} onChange={(e) => setSubcategory(e.target.value)} required className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)]"><option value="">Выберите тип</option>{SUBCATEGORIES[category as keyof typeof SUBCATEGORIES].map((option) => <option key={option}>{option}</option>)}</select></div>}

      <div>
        <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
          Цвет
        </label>
        <input
          type="text"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          required
          placeholder="Например: чёрный, синий"
          className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)] placeholder:text-[#9b9185]"
        />
      </div>

      <div><label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">Своё название <span className="font-normal text-[#6f6a61]">необязательно</span></label><input value={customName} onChange={(e) => setCustomName(e.target.value)} maxLength={80} placeholder="Например: любимый синий топ" className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)] placeholder:text-[#9b9185]" /></div>

      <div className={`grid gap-4 ${supportsFit(category) ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {supportsFit(category) && <label className="text-sm font-semibold text-[var(--color-fg)]">Посадка<select value={fit} onChange={(e) => setFit(e.target.value)} className="mt-2 w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 font-normal">{FITS.map((option) => <option key={option}>{option}</option>)}</select></label>}
        <label className="text-sm font-semibold text-[var(--color-fg)]">Принт / фактура<select value={pattern} onChange={(e) => setPattern(e.target.value)} className="mt-2 w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 font-normal">{PATTERNS.map((option) => <option key={option}>{option}</option>)}</select></label>
      </div>

      {supportsLength(category, subcategory) && <label className="block text-sm font-semibold text-[var(--color-fg)]">Длина<select value={length} onChange={(e) => setLength(e.target.value)} className="mt-2 w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 font-normal"><option value="">Не указывать</option>{LENGTHS.map((option) => <option key={option}>{option}</option>)}</select></label>}

      {category === 'Верх' && <label className="block text-sm font-semibold text-[var(--color-fg)]">Роль в образе<select value={layerRole} onChange={(e) => setLayerRole(e.target.value)} className="mt-2 w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 font-normal">{LAYER_ROLES.map((option) => <option key={option}>{option}</option>)}</select></label>}

      {supportsSeason(category) && <div>
        <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
          Сезон
        </label>
        <select
          value={season}
          onChange={(e) => setSeason(e.target.value)}
          required
          className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)]"
        >
          <option value="">Выберите сезон</option>
          {SEASONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>}

      <div>
        <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
          Стиль
        </label>
        <select
          value={style}
          onChange={(e) => setStyle(e.target.value)}
          required
          className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)]"
        >
          <option value="">Выберите стиль</option>
          {STYLES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
          Описание
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Краткое описание вещи"
          className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)] placeholder:text-[#9b9185]"
        />
      </div>

      <details className="rounded-2xl border border-[var(--color-line)] bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold text-[var(--color-fg)]">Дополнительные характеристики</summary>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {supportsWarmth(category) && <div>
          <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
            Теплота (1-5)
          </label>
          <input
            type="number"
            min="1"
            max="5"
            value={Number.isNaN(warmth) ? '' : warmth}
            onChange={(e) => setWarmth(e.target.value === '' ? Number.NaN : e.target.valueAsNumber)}
            className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)]"
          />
          <p className="mt-1 text-xs text-[#6f6a61]">1 — лёгкая, 5 — тёплая</p>
        </div>}

        <div>
          <label className="mb-2 block text-sm font-semibold text-[var(--color-fg)]">
            Формальность (1-5)
          </label>
          <input
            type="number"
            min="1"
            max="5"
            required
            value={Number.isNaN(formality) ? '' : formality}
            onChange={(e) => setFormality(e.target.value === '' ? Number.NaN : e.target.valueAsNumber)}
            className="w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 text-[var(--color-fg)]"
          />
          <p className="mt-1 text-xs text-[#6f6a61]">1 — спорт/дом, 5 — деловой</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-[var(--color-fg)]">Комфорт (1–5)<input type="number" min="1" max="5" required value={Number.isNaN(comfort) ? '' : comfort} onChange={(e) => setComfort(e.target.value === '' ? Number.NaN : e.target.valueAsNumber)} className="mt-2 w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 font-normal" /></label>
        <label className="text-sm font-semibold text-[var(--color-fg)]">Уверенность (1–5)<input type="number" min="1" max="5" required value={Number.isNaN(confidence) ? '' : confidence} onChange={(e) => setConfidence(e.target.value === '' ? Number.NaN : e.target.valueAsNumber)} className="mt-2 w-full rounded-xl border border-[#cfc2b2] bg-white px-3 py-3 font-normal" /></label>
      </div>

      <div className="space-y-3 rounded-2xl bg-[#f3ede4] p-4">
        <label className="flex items-start gap-3 text-sm leading-5"><input type="checkbox" checked={needsUnderlayer} onChange={(e) => setNeedsUnderlayer(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" /><span><strong className="block">Нужен особый нижний слой</strong><span className="block text-xs text-[#6f6a61]">Например, вещь просвечивает</span></span></label>
        {(category === 'Обувь' || category === 'Верхняя одежда') && <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={rainSafe} onChange={(e) => setRainSafe(e.target.checked)} className="h-5 w-5" /><span><strong>Подходит для дождя</strong></span></label>}
        {(category === 'Обувь' || category === 'Верхняя одежда' || category === 'Аксессуар') && <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={frostSuitable} onChange={(e) => setFrostSuitable(e.target.checked)} className="h-5 w-5" /><span><strong>Подходит для сильного мороза</strong><small className="block text-xs font-normal text-[#6f6a61]">Ниже 0°</small></span></label>}
        {['Верх', 'Низ', 'Комплект', 'Обувь', 'Верхняя одежда'].includes(category) && <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={trainingSuitable} onChange={(e) => setTrainingSuitable(e.target.checked)} className="h-5 w-5" /><span><strong>Подходит для тренировки</strong></span></label>}
      </div>
      </details>

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={busy}
          className="flex-1 rounded-xl bg-[#6f1820] px-4 py-3 font-semibold text-white transition active:scale-[0.98] disabled:opacity-40"
        >
          {loading ? (photoFile ? 'Загружаю и добавляю…' : 'Добавляю…') : 'Добавить вещь'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-[#cfc2b2] px-4 py-3 font-semibold text-[#685f55] transition active:scale-[0.98]"
          >
            Отмена
          </button>
        )}
      </div>
    </form>
  )
}
