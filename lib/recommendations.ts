import { Item } from './supabase'
import { moscowDate } from './date'

export const OCCASIONS = ['На каждый день', 'Университет', 'Ресторан / свидание', 'Праздник / на выход', 'Пляж / бассейн', 'Активный отдых'] as const
export const OCCASION_DESCRIPTIONS: Record<typeof OCCASIONS[number], string> & Partial<Record<LegacyOccasion, string>> = {
  'На каждый день': 'Спокойный универсальный образ без строгого повода.',
  Университет: 'Удобно на несколько часов, уместно для занятий и дороги.',
  'Ресторан / свидание': 'Более собранный и красивый образ, но без обязательного дресс-кода.',
  'Праздник / на выход': 'Нарядный образ для события, вечеринки или особого вечера.',
  'Пляж / бассейн': 'Купальник и лёгкие дополнения.',
  'Активный отдых': 'Удобство и практичность важнее нарядности.',
}
export const WEATHER = ['Жарко', 'Тепло', 'Прохладно', 'Холодно', 'Мороз'] as const
export const WEATHER_DESCRIPTIONS: Record<Weather, string> = {
  Жарко: 'Выше 25° — самые лёгкие и дышащие вещи.',
  Тепло: 'Примерно 18–25° — без обязательного верхнего слоя.',
  Прохладно: 'Примерно 7–17° — может понадобиться один дополнительный слой.',
  Холодно: '0…+6° — нужна тёплая верхняя одежда.',
  Мороз: 'Ниже 0° — нужны вещи для сильного мороза.',
}

type LegacyOccasion = 'Прогулка' | 'По делам' | 'Деловое выступление' | 'Поездка' | 'Тренировка'
export type Occasion = typeof OCCASIONS[number] | LegacyOccasion
export type Weather = typeof WEATHER[number]

export type OutfitRequest = {
  occasion: Occasion
  weather: Weather
  style: string
  rain?: boolean
  transport?: 'Пешком' | 'Автобус' | 'Такси'
  requiredItemId?: string
  rediscover?: boolean
}

export type OutfitRecommendation = {
  items: Item[]
  reason: string
  score: number
}

export type FeatureWeights = {
  weather: number
  formality: number
  style: number
  comfort: number
  confidence: number
  variety: number
  color: number
}

export type OutfitPreferences = Record<string, number> | {
  itemScores: Record<string, number>
  rejectedCombos: string[][]
  featureWeights?: Partial<FeatureWeights>
}

export function explicitOutfitScore(reasons: string[] = []) {
  const value = reasons.find((reason) => /^Оценка: [1-5]$/.test(reason))
  return value ? Number(value.split(': ')[1]) : null
}

export function learnFeatureWeights(weights: Partial<FeatureWeights> = {}, rating: -1 | 1, reasons: string[] = []) {
  const next = { ...weights }
  const score = explicitOutfitScore(reasons)
  if (rating === -1) {
    if (reasons.includes('Не по погоде')) next.weather = Math.min(3, (next.weather || 1.2) + 0.2)
    if (reasons.includes('Не по случаю')) next.formality = Math.min(3, (next.formality || 1.1) + 0.2)
    if (reasons.includes('Неудобно')) next.comfort = Math.min(3, (next.comfort || 0.8) + 0.2)
    if (reasons.includes('Не нравится сочетание')) next.color = Math.min(3, (next.color || 1) + 0.2)
  }
  if (rating === 1 && reasons.length === 0) next.style = Math.min(3, (next.style || 1) + 0.05)
  if (score !== null && score >= 4) next.style = Math.min(3, (next.style || 1) + 0.05)
  return next
}

function learnedPreferences(preferences: OutfitPreferences) {
  const structured = typeof preferences.itemScores === 'object'
    ? preferences as { itemScores: Record<string, number>, rejectedCombos: string[][], featureWeights?: Partial<FeatureWeights> }
    : { itemScores: preferences as Record<string, number>, rejectedCombos: [] }
  return {
    ...structured,
    featureWeights: {
      weather: 1.2,
      formality: 1.1,
      style: 1,
      comfort: 0.8,
      confidence: 0.5,
      variety: 0.5,
      color: 1,
      ...structured.featureWeights,
    } satisfies FeatureWeights,
  }
}

const targetWarmth: Record<Weather, number> = { Жарко: 1, Тепло: 2, Прохладно: 3, Холодно: 4, Мороз: 5 }
const targetFormality: Record<Occasion, number> = {
  'На каждый день': 2,
  Университет: 3,
  'Ресторан / свидание': 4,
  'Праздник / на выход': 5,
  'Пляж / бассейн': 1,
  'Активный отдых': 1,
  Прогулка: 2,
  'По делам': 1,
  'Деловое выступление': 5,
  Поездка: 2,
  Тренировка: 1,
}
const neutralColors = ['бел', 'черн', 'сер', 'беж', 'корич', 'молоч', 'джинс', 'темно-син']
const colorPairs = [['син', 'беж'], ['голуб', 'корич'], ['зелен', 'беж'], ['бордов', 'сер'], ['красн', 'черн']]

function includesColor(color: string, samples: string[]) {
  const normalized = color.toLowerCase().replace('ё', 'е')
  return samples.some((sample) => normalized.includes(sample))
}

function colorScore(first: string, second: string) {
  const a = first.toLowerCase()
  const b = second.toLowerCase()
  if (a === b) return 1
  if (includesColor(a, neutralColors) || includesColor(b, neutralColors)) return 2
  return colorPairs.some(([left, right]) =>
    (a.includes(left) && b.includes(right)) || (a.includes(right) && b.includes(left))
  ) ? 2 : 0
}

function outfitBalance(items: Item[]) {
  if (items.length < 2) return 0
  const warmth = items.map(inferredWarmth)
  const formality = items.map(inferredFormality)
  const warmthSpread = Math.max(...warmth) - Math.min(...warmth)
  const formalitySpread = Math.max(...formality) - Math.min(...formality)
  return Math.max(0, 3 - warmthSpread) + Math.max(0, 3 - formalitySpread)
}

function inferredWarmth(item: Item) {
  if (item.warmth) return item.warmth
  if (item.season === 'Лето') return 1
  if (item.season === 'Зима') return 5
  return 3
}

function isBulkyTop(item: Item) {
  const name = `${item.subcategory || ''} ${item.custom_name || ''} ${item.description || ''}`.toLowerCase()
  return item.category === 'Верх' && (inferredWarmth(item) >= 3 || /свитер|худи|толстов|кофт|кардиган/.test(name))
}

function inferredFormality(item: Item) {
  if (item.formality) return item.formality
  if (item.style === 'Деловой' || item.style === 'Нарядный') return 4
  if (item.style === 'Спортивный') return 1
  return 2
}

function isNonBasicDress(item: Item) {
  if (item.category !== 'Платье') return false
  const name = `${item.subcategory || ''} ${item.custom_name || ''} ${item.description || ''}`.toLowerCase()
  return item.style === 'Нарядный'
    || (item.formality || 0) >= 4
    || Boolean(item.pattern && item.pattern !== 'Однотонная')
    || /вечерн|коктейльн|атлас|кружев|цветоч|принт|пайет|блёст/.test(name)
}

function isFrostReady(item: Item) {
  const name = `${item.subcategory || ''} ${item.custom_name || ''} ${item.description || ''}`.toLowerCase()
  return item.ai_meta?.frost_suitable === true
    || (item.category === 'Верхняя одежда' && (item.warmth || 0) >= 5 && /пуховик|зимн|парка/.test(name))
    || (item.category === 'Обувь' && (item.warmth || 0) >= 5 && /сапог|ботинк|угг|дутик/.test(name))
    || (item.category === 'Аксессуар' && /шарф|шапк|перчат|снуд/.test(name) && (item.warmth || 0) >= 4)
}

function itemScore(item: Item, request: OutfitRequest, preferences: OutfitPreferences = {}) {
  const learned = learnedPreferences(preferences)
  const style = item.style === request.style ? 4 : item.style === 'Повседневный' ? 1 : 0
  const warmth = 3 - Math.abs(inferredWarmth(item) - targetWarmth[request.weather])
  const formality = 3 - Math.abs(inferredFormality(item) - targetFormality[request.occasion])
  const scores = learned.itemScores
  const comfort = (item.comfort || 3) - 3
  const confidence = (item.confidence || 3) - 3
  const activeComfort = request.transport === 'Пешком' || request.transport === 'Автобус' ? comfort * 2 : comfort
  const daysSinceWorn = item.last_worn_at ? (Date.now() - new Date(item.last_worn_at).getTime()) / 86400000 : 90
  const rediscover = request.rediscover ? Math.min(4, daysSinceWorn / 30) * learned.featureWeights.variety : 0
  return style * learned.featureWeights.style
    + warmth * learned.featureWeights.weather
    + formality * learned.featureWeights.formality
    + activeComfort * learned.featureWeights.comfort
    + confidence * learned.featureWeights.confidence
    + rediscover
    + (scores[item.id] || 0)
}

function buildReason(request: OutfitRequest, hasOuterwear: boolean) {
  const layer = hasOuterwear ? ' Добавлен верхний слой для комфорта.' : ''
  return `${request.style} образ для повода «${request.occasion.toLowerCase()}» и погоды «${request.weather.toLowerCase()}». Цвета и уровень формальности сочетаются.${layer}`
}

function itemOverlap(first: Item[], second: Item[]) {
  const secondIds = new Set(second.map((item) => item.id))
  return first.filter((item) => secondIds.has(item.id)).length
}

function weatherAdjustment(items: Item[], request: OutfitRequest) {
  if (request.weather === 'Жарко' || request.weather === 'Тепло') return 0
  const hasSkirtOrDress = items.some((item) => item.category === 'Платье' || (item.category === 'Низ' && /юбк/.test(`${item.subcategory || ''} ${item.description || ''}`.toLowerCase())))
  if (!hasSkirtOrDress) return 0
  const hasLegCoverage = items.some((item) => item.category === 'Обувь' && /сапог|ботинк/.test(`${item.subcategory || ''} ${item.description || ''}`.toLowerCase()))
  const hasOuterwear = items.some((item) => item.category === 'Верхняя одежда')
  return hasLegCoverage || hasOuterwear ? 0 : -2
}

function itemIdentity(item: Item) {
  const photo = item.photo_url?.split('?')[0]
  if (photo) return `photo:${photo}`.toLowerCase()
  const name = (item.custom_name || item.description || '').replace(/\s*[·-]\s*вариант\s*\d+$/i, '').trim()
  return name
    ? `${item.category}|${item.subcategory || ''}|${name}|${item.color}`.toLowerCase()
    : item.photo_url?.split('?')[0] || item.id
}

export function recommendOutfits(items: Item[], request: OutfitRequest, limit = 3, preferences: OutfitPreferences = {}): OutfitRecommendation[] {
  const today = moscowDate()
  const allowsSports = request.occasion === 'Тренировка' || request.occasion === 'Активный отдых'
  const everydayOccasion = ['На каждый день', 'Университет', 'Прогулка', 'Поездка'].includes(request.occasion)
  const availableItems = items.filter((item) => (!item.availability || item.availability === 'available') && (!item.snoozed_until || item.snoozed_until < today) && (!everydayOccasion || !isNonBasicDress(item)) && (request.weather !== 'Мороз' || isFrostReady(item) || !['Верхняя одежда', 'Обувь', 'Аксессуар'].includes(item.category)) && (allowsSports || item.style !== 'Спортивный' || (request.occasion === 'Пляж / бассейн' && item.category === 'Купальник')))
  const byCategory = (category: string) => {
    const ranked = availableItems
    .filter((item) => item.category === category)
    .sort((a, b) => itemScore(b, request, preferences) - itemScore(a, request, preferences))
    .filter((item, index, sorted) => sorted.findIndex((candidate) => itemIdentity(candidate) === itemIdentity(item)) === index)
    const required = request.requiredItemId && ranked.find((item) => item.id === request.requiredItemId)
    return [...ranked.slice(0, 5), ...(required && !ranked.slice(0, 5).some((item) => item.id === required.id) ? [required] : [])]
  }

  const isBeach = request.occasion === 'Пляж / бассейн'
  const isTraining = request.occasion === 'Тренировка'

  const suitableForTraining = (item: Item) => item.id === request.requiredItemId || item.style === 'Спортивный' || item.training_suitable === true || item.ai_meta?.training_suitable === true
  const tops = byCategory('Верх').filter((item) => item.layer_role !== 'Второй слой' && (!isTraining || suitableForTraining(item)))
  const bottoms = byCategory('Низ').filter((item) => !isTraining || suitableForTraining(item))
  const shoes: Array<Item | null> = byCategory('Обувь').filter((item) => (!isTraining || suitableForTraining(item)) && (!isBeach || ['Сандалии', 'Босоножки', 'Обувь на платформе'].includes(item.subcategory || '')))
  if (shoes.length === 0) shoes.push(null)

  const outerwearItems = byCategory('Верхняя одежда').filter((item) => !isTraining || suitableForTraining(item))
  const outerwear: Array<Item | null> = isBeach || request.weather === 'Жарко' || request.weather === 'Тепло'
    ? [null]
    : outerwearItems.length > 0 ? outerwearItems.filter((item) => request.weather !== 'Мороз' || isFrostReady(item)) : [null]
  const secondLayers: Array<Item | null> = isBeach
    ? [null, ...byCategory('Верх').filter((item) => item.subcategory === 'Пляжная накидка').slice(0, 2)]
    : request.weather === 'Жарко' || request.weather === 'Тепло' ? [null] : [null, ...byCategory('Верх').filter((item) => item.layer_role === 'Второй слой' && (!isTraining || suitableForTraining(item))).slice(0, 2)]
  const accessories = byCategory('Аксессуар').filter((item) => !isBeach || ['Очки', 'Головной убор'].includes(item.subcategory || ''))
  const extras: Array<Item | null> = isTraining ? [null] : [null, ...byCategory('Сумка').filter((item) => !isBeach || item.subcategory === 'Пляжная сумка').slice(0, 2), ...accessories.slice(0, 2)]
  const candidates = new Map<string, OutfitRecommendation>()
  const cores: Item[][] = []

  if (isBeach) byCategory('Купальник').forEach((item) => cores.push([item]))
  else {
    for (const top of tops) for (const bottom of bottoms) cores.push([top, bottom])
    byCategory('Платье').filter((item) => !isTraining || suitableForTraining(item)).forEach((item) => cores.push([item]))
    byCategory('Комплект').filter((item) => !isTraining || suitableForTraining(item)).forEach((item) => cores.push([item]))
  }

  for (const core of cores) {
      for (const shoe of shoes) {
        for (const layer of outerwear) {
          for (const secondLayer of secondLayers) {
          for (const extra of extras) {
            if (secondLayer && (core.length !== 2 || core[0].layer_role !== 'Базовый слой' || core.some(isBulkyTop))) continue
            const outfit = [...core, shoe, secondLayer, layer, extra].filter((item): item is Item => item !== null)
            if (new Set(outfit.map(itemIdentity)).size !== outfit.length) continue
            if (request.requiredItemId && !outfit.some((item) => item.id === request.requiredItemId)) continue
            const scoredItems = outfit.filter((item) => !['Аксессуар', 'Сумка'].includes(item.category))
            const itemTotal = scoredItems.reduce((sum, item) => sum + itemScore(item, request, preferences), 0) / scoredItems.length * 3
              + (outfit.length - scoredItems.length) * 0.25
            const colors = core.length > 1 ? colorScore(core[0].color, core[1].color) : 2
            const coldLayerPenalty = ['Холодно', 'Мороз'].includes(request.weather) && !layer ? -5 : 0
            const rainPenalty = request.rain && !outfit.some((item) => item.rain_safe) ? -5 : 0
            const printPenalty = outfit.filter((item) => item.pattern && item.pattern !== 'Однотонная').length > 1 ? -3 : 0
            const weights = learnedPreferences(preferences).featureWeights
            const candidate = {
              items: outfit,
              score: itemTotal + colors * weights.color + outfitBalance(outfit) + weatherAdjustment(outfit, request) * weights.weather + coldLayerPenalty + rainPenalty + printPenalty,
              reason: buildReason(request, Boolean(layer)),
            }
            const key = outfit.map((item) => item.id).sort().join(':')
            const existing = candidates.get(key)
            if (!existing || candidate.score > existing.score) candidates.set(key, candidate)
          }
          }
        }
      }
  }

  if (candidates.size === 0) {
    if (isBeach) return []
    const fallback = availableItems.filter((item) => !isTraining || suitableForTraining(item))
      .sort((a, b) => itemScore(b, request, preferences) - itemScore(a, request, preferences))
      .filter((item, index, sorted) => sorted.findIndex((candidate) => candidate.category === item.category) === index)
      .slice(0, 4)
    const required = request.requiredItemId && availableItems.find((item) => item.id === request.requiredItemId)
    if (required && !fallback.some((item) => item.id === required.id)) fallback.unshift(required)
    return fallback.length >= 2 ? [{
      items: fallback,
      score: fallback.reduce((sum, item) => sum + itemScore(item, request, preferences), 0),
      reason: buildReason(request, fallback.some((item) => item.category === 'Верхняя одежда')),
    }] : []
  }

  const unique = [...candidates.values()]
    .sort((a, b) => b.score - a.score)
    .filter((candidate) => {
      const rejected = learnedPreferences(preferences).rejectedCombos.some((combo) => {
        const ids = new Set(candidate.items.map((item) => item.id))
        return combo.filter((id) => ids.has(id)).length >= Math.max(2, Math.min(combo.length, ids.size) - 1)
      })
      return !rejected
    })

  const varied: OutfitRecommendation[] = []
  const remaining = [...unique]
  const baseCategories = ['Верх', 'Низ', 'Платье', 'Комплект', 'Купальник']
  const isSameBase = (candidate: OutfitRecommendation, selected: OutfitRecommendation) => {
    const base = candidate.items.filter((item) => baseCategories.includes(item.category))
    const selectedBase = selected.items.filter((item) => baseCategories.includes(item.category))
    const selectedIds = new Set(selectedBase.map((item) => item.id))
    return base.length > 0 && base.length === selectedBase.length && base.every((item) => selectedIds.has(item.id))
  }

  // Keep the best result first, then trade a small amount of score for a
  // genuinely different outfit. This prevents three variants from sharing
  // the same top, shoes and bag when the wardrobe has alternatives.
  while (varied.length < limit && remaining.length > 0) {
    const nonDuplicateBase = remaining.filter((candidate) => !varied.some((selected) => isSameBase(candidate, selected)))
    const distinctEnough = (candidate: OutfitRecommendation) => varied.every((selected) => {
      const overlap = itemOverlap(candidate.items, selected.items)
      const allowedOverlap = Math.max(1, Math.floor(Math.min(candidate.items.length, selected.items.length) * 0.45))
      return overlap <= allowedOverlap
    })
    const diversePool = nonDuplicateBase.filter(distinctEnough)
    const selectedHasDress = varied.some((candidate) => candidate.items.some((item) => item.category === 'Платье'))
    const selectedHasSeparate = varied.some((candidate) => candidate.items.some((item) => item.category === 'Низ') && candidate.items.some((item) => item.category === 'Верх'))
    const remainingHasDress = diversePool.some((candidate) => candidate.items.some((item) => item.category === 'Платье'))
    const remainingHasSeparate = diversePool.some((candidate) => candidate.items.some((item) => item.category === 'Низ') && candidate.items.some((item) => item.category === 'Верх'))
    const firstEverydaySeparate = everydayOccasion && varied.length === 0 && remainingHasSeparate
    const balancedPool = selectedHasDress && remainingHasSeparate
      ? diversePool.filter((candidate) => candidate.items.some((item) => item.category === 'Низ') && candidate.items.some((item) => item.category === 'Верх'))
      : selectedHasSeparate && remainingHasDress
        ? diversePool.filter((candidate) => candidate.items.some((item) => item.category === 'Платье'))
        : diversePool
    const everydayPool = firstEverydaySeparate
      ? diversePool.filter((candidate) => candidate.items.some((item) => item.category === 'Низ') && candidate.items.some((item) => item.category === 'Верх'))
      : balancedPool
    const pool = everydayPool.length > 0
      ? everydayPool
      : balancedPool.length > 0
      ? balancedPool
      : diversePool.length > 0
        ? diversePool
        : (nonDuplicateBase.length > 0 ? nonDuplicateBase : remaining)
    const next = [...pool].sort((a, b) => {
      if (varied.length === 0) return b.score - a.score
      const overlapScore = (candidate: OutfitRecommendation) => Math.max(...varied.map((selected) => itemOverlap(candidate.items, selected.items)), 0)
      return (b.score - overlapScore(b) * 8) - (a.score - overlapScore(a) * 8)
    })[0]
    varied.push(next)
    remaining.splice(remaining.indexOf(next), 1)
  }

  return varied
}

export function recommendDailyOutfit(items: Item[], apparentTemperature: number | null, rain = false): OutfitRecommendation | null {
  const temperature = apparentTemperature ?? 12
  const weather: Weather = temperature >= 26 ? 'Жарко' : temperature >= 18 ? 'Тепло' : temperature < 0 ? 'Мороз' : temperature <= 5 ? 'Холодно' : 'Прохладно'
  const freezing = temperature <= 0
  const everyday = items.filter((item) => {
    if (['Домашняя одежда', 'Купальник', 'Комплект'].includes(item.category)) return false
    if (!['Повседневный', 'Деловой'].includes(item.style)) return false
    if (inferredFormality(item) > 3) return false
    const name = `${item.subcategory || ''} ${item.custom_name || ''} ${item.description || ''}`.toLowerCase()
    if (/вечерн|коктейльн|пижам|домашн|трениров|волейбол|купальник/.test(name)) return false
    if (!freezing) return true
    if (item.category === 'Платье') return false
    if (item.category === 'Низ') return !/юбк|шорт/.test(name) && inferredWarmth(item) >= 3
    if (item.category === 'Обувь') return inferredWarmth(item) >= 4 && /ботинк|сапог|угг|дутик/.test(name)
    if (item.category === 'Верхняя одежда') return inferredWarmth(item) >= 4
    if (item.category === 'Верх') return !/жилет|без рукавов|майка/.test(name) && inferredWarmth(item) >= (temperature <= -5 ? 4 : 3)
    if (item.category === 'Аксессуар') return /шарф|шапк|перчат|снуд/.test(name)
    return true
  })
  const request: OutfitRequest = { occasion: 'На каждый день', weather, style: 'Повседневный', rain }
  const originals = new Map(everyday.map((item) => [item.id, item]))
  const dailyItems = everyday.map((item) => item.category === 'Верх' && item.layer_role === 'Второй слой' && isBulkyTop(item)
    ? { ...item, layer_role: 'Самостоятельная вещь' }
    : item)
  const candidates = recommendOutfits(dailyItems, request, 12).filter(({ items: outfit }) => {
    const categories = new Set(outfit.map((item) => item.category))
    return categories.has('Обувь')
      && (categories.has('Платье') || (categories.has('Верх') && categories.has('Низ')))
      && (!freezing || categories.has('Верхняя одежда'))
  })
  if (!candidates.length) return null
  const best = candidates.slice(0, Math.min(3, candidates.length))
  const day = Number(moscowDate().slice(-2))
  const chosen = best[day % best.length]
  return { ...chosen, items: chosen.items.map((item) => originals.get(item.id) || item) }
}

function outfitKey(items: Item[]) {
  return items.map((item) => item.id).sort().join(':')
}

export function pickDailyOutfit(candidates: OutfitRecommendation[], recentItemIds: string[][], date = new Date()) {
  if (candidates.length === 0) return null
  const recentKeys = new Set(recentItemIds.map((ids) => [...ids].sort().join(':')))
  const fresh = candidates.filter((candidate) => !recentKeys.has(outfitKey(candidate.items)))
  const previousKey = recentItemIds[0] ? [...recentItemIds[0]].sort().join(':') : null
  const changed = candidates.filter((candidate) => outfitKey(candidate.items) !== previousKey)
  const pool = fresh.length > 0 ? fresh : changed.length > 0 ? changed : candidates
  const recent = recentItemIds.slice(0, 3).map((ids) => new Set(ids))
  const similarity = (candidate: OutfitRecommendation) => {
    const base = candidate.items.filter((item) => ['Верх', 'Низ', 'Платье', 'Комплект', 'Купальник'].includes(item.category))
    if (!base.length || !recent.length) return 0
    return Math.max(...recent.map((ids) => base.filter((item) => ids.has(item.id)).length / base.length))
  }
  const day = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000)
  const stableHash = (value: string) => {
    let hash = 2166136261
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index)
      hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
  }
  const dailyOrder = (candidate: OutfitRecommendation) => stableHash(`${day}:${outfitKey(candidate.items)}`)
  pool.sort((a, b) => similarity(a) - similarity(b) || dailyOrder(a) - dailyOrder(b) || b.score - a.score)
  return pool[0]
}

export function replaceOutfitItem(items: Item[], result: OutfitRecommendation, itemId: string, request: OutfitRequest, preferences: OutfitPreferences = {}) {
  const current = result.items.find((item) => item.id === itemId)
  if (!current) return result
  const used = new Set(result.items.map((item) => item.id))
  const today = moscowDate()
  const replacement = items
    .filter((item) => item.category === current.category && !used.has(item.id) && (!item.availability || item.availability === 'available') && (!item.snoozed_until || item.snoozed_until < today) && (request.occasion !== 'Тренировка' || item.style === 'Спортивный' || item.training_suitable === true || item.ai_meta?.training_suitable === true))
    .sort((a, b) => itemScore(b, request, preferences) - itemScore(a, request, preferences))[0]
  return replacement ? { ...result, items: result.items.map((item) => item.id === itemId ? replacement : item) } : result
}

export function buildPackingList(items: Item[], request: OutfitRequest, days: number) {
  const outfits = recommendOutfits(items, request, Math.min(Math.max(days, 2), 14))
  const packed = new Map<string, Item>()
  outfits.forEach((outfit) => outfit.items.forEach((item) => packed.set(item.id, item)))
  return [...packed.values()]
}

export function recommendOutfit(items: Item[], season: string, style: string) {
  const weather: Weather = season === 'Зима' ? 'Холодно' : season === 'Лето' ? 'Жарко' : 'Прохладно'
  return recommendOutfits(items, { occasion: 'На каждый день', weather, style }, 1)[0] ?? null
}
