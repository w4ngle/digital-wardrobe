import { describe, expect, it } from 'vitest'
import { Item } from './supabase'
import { buildPackingList, explicitOutfitScore, learnFeatureWeights, pickDailyOutfit, recommendDailyOutfit, recommendOutfits, replaceOutfitItem } from './recommendations'

const item = (id: string, category: string, color: string, style = 'Повседневный', warmth = 3): Item => ({
  id, category, color, style, warmth,
  formality: style === 'Деловой' ? 4 : 2,
  season: warmth >= 4 ? 'Зима' : warmth <= 2 ? 'Лето' : 'Демисезон',
  photo_url: null,
  created_at: '2026-01-01T00:00:00Z',
})

describe('recommendOutfits', () => {
  it('builds a warm everyday outfit for freezing weather instead of a dress or sports kit', () => {
    const result = recommendDailyOutfit([
      { ...item('dress', 'Платье', 'молочный', 'Повседневный', 4), custom_name: 'Трикотажное платье' },
      { ...item('sweater', 'Верх', 'молочный', 'Повседневный', 4), custom_name: 'Вязаный свитер' },
      { ...item('trousers', 'Низ', 'тёмно-синий', 'Повседневный', 4), custom_name: 'Тёплые брюки' },
      { ...item('boots', 'Обувь', 'чёрный', 'Повседневный', 5), custom_name: 'Зимние ботинки' },
      { ...item('parka', 'Верхняя одежда', 'оливковый', 'Повседневный', 5), custom_name: 'Тёплая парка' },
      { ...item('vest', 'Верх', 'бежевый', 'Повседневный', 5), custom_name: 'Утеплённый жилет', layer_role: 'Второй слой' },
      { ...item('sports', 'Комплект', 'чёрный', 'Спортивный', 4), custom_name: 'Форма для тренировки' },
    ], -13)

    expect(result?.items.map((piece) => piece.id)).toEqual(expect.arrayContaining(['sweater', 'trousers', 'boots', 'parka']))
    expect(result?.items.map((piece) => piece.id)).not.toContain('dress')
    expect(result?.items.map((piece) => piece.id)).not.toContain('sports')
    expect(result?.items.map((piece) => piece.id)).not.toContain('vest')
  })

  it('does not replace a missing winter layer with a dressy or thin item', () => {
    const result = recommendDailyOutfit([
      { ...item('dress', 'Платье', 'белый', 'Нарядный', 2), custom_name: 'Вечернее платье' },
      { ...item('top', 'Верх', 'белый', 'Повседневный', 4), custom_name: 'Свитер' },
      { ...item('bottom', 'Низ', 'синий', 'Повседневный', 4), custom_name: 'Брюки' },
      { ...item('shoes', 'Обувь', 'чёрный', 'Повседневный', 2), custom_name: 'Балетки' },
    ], -8)

    expect(result).toBeNull()
  })

  it('learns which feature needs more weight from feedback reasons', () => {
    const weights = learnFeatureWeights({}, -1, ['Не по погоде', 'Неудобно'])

    expect(weights.weather).toBeGreaterThan(1.2)
    expect(weights.comfort).toBeGreaterThan(0.8)
  })

  it('reads a numeric outfit score from stored feedback', () => {
    expect(explicitOutfitScore(['Оценка: 5'])).toBe(5)
    expect(explicitOutfitScore(['Не по погоде'])).toBeNull()
  })

  it('does not use sports clothing for an ordinary daily outfit', () => {
    const [result] = recommendOutfits([
      item('casual-top', 'Верх', 'белый'),
      item('sport-top', 'Верх', 'черный', 'Спортивный'),
      item('jeans', 'Низ', 'синий'),
      item('boots', 'Обувь', 'черный'),
      item('coat', 'Верхняя одежда', 'оливковый'),
    ], { occasion: 'На каждый день', weather: 'Прохладно', style: 'Повседневный' })

    expect(result.items.map((candidate) => candidate.id)).not.toContain('sport-top')
  })

  it('keeps sports clothes out of ordinary occasions even when sport style is selected', () => {
    const [result] = recommendOutfits([
      item('sport-top', 'Верх', 'черный', 'Спортивный'),
      item('casual-top', 'Верх', 'белый'),
      item('bottom', 'Низ', 'синий'),
    ], { occasion: 'На каждый день', weather: 'Тепло', style: 'Спортивный' })

    expect(result.items.map((candidate) => candidate.id)).not.toContain('sport-top')
  })

  it('prefers matching style', () => {
    const [result] = recommendOutfits([
      item('top-casual', 'Верх', 'белый'),
      item('top-sport', 'Верх', 'красный', 'Спортивный'),
      item('bottom', 'Низ', 'синий'),
      item('shoes', 'Обувь', 'белый'),
    ], { occasion: 'На каждый день', weather: 'Прохладно', style: 'Повседневный' })

    expect(result.items.map((candidate) => candidate.id)).toContain('top-casual')
  })

  it('adds outerwear for cold weather', () => {
    const [result] = recommendOutfits([
      item('top', 'Верх', 'белый', 'Повседневный', 4),
      item('bottom', 'Низ', 'черный', 'Повседневный', 4),
      item('coat', 'Верхняя одежда', 'серый', 'Повседневный', 5),
    ], { occasion: 'Прогулка', weather: 'Холодно', style: 'Повседневный' })

    expect(result.items.map((candidate) => candidate.id)).toContain('coat')
  })

  it('returns a fallback for a small wardrobe', () => {
    const results = recommendOutfits([
      item('top', 'Верх', 'белый'),
      item('shoes', 'Обувь', 'черный'),
    ], { occasion: 'На каждый день', weather: 'Тепло', style: 'Повседневный' })

    expect(results[0].items).toHaveLength(2)
  })

  it('adds the best matching accessory when available', () => {
    const [result] = recommendOutfits([
      item('top', 'Верх', 'белый'),
      item('bottom', 'Низ', 'черный'),
      item('shoes', 'Обувь', 'белый'),
      item('cap', 'Аксессуар', 'зеленый'),
    ], { occasion: 'Прогулка', weather: 'Тепло', style: 'Повседневный' })

    expect(result.items.map((candidate) => candidate.id)).toContain('cap')
  })

  it('returns meaningfully different variants when the wardrobe allows it', () => {
    const results = recommendOutfits([
      item('top-1', 'Верх', 'белый'),
      item('top-2', 'Верх', 'серый'),
      item('bottom-1', 'Низ', 'черный'),
      item('bottom-2', 'Низ', 'синий'),
      item('shoes-1', 'Обувь', 'белый'),
      item('shoes-2', 'Обувь', 'черный'),
    ], { occasion: 'На каждый день', weather: 'Тепло', style: 'Повседневный' })

    expect(results).toHaveLength(3)
    expect(new Set(results.flatMap((result) => result.items.map((candidate) => candidate.id))).size).toBeGreaterThan(3)
    const baseKeys = results.map((result) => result.items
      .filter((candidate) => ['Верх', 'Низ', 'Платье', 'Комплект'].includes(candidate.category))
      .map((candidate) => candidate.id).sort().join(':'))
    expect(new Set(baseKeys).size).toBe(results.length)
  })

  it('excludes dresses from everyday variants when separates are available', () => {
    const results = recommendOutfits([
      { ...item('dress-1', 'Платье', 'зелёный', 'Нарядный'), custom_name: 'Красивое платье 1', formality: 5, pattern: 'Цветочный принт' },
      { ...item('dress-2', 'Платье', 'синий', 'Нарядный'), custom_name: 'Красивое платье 2', formality: 5, pattern: 'Атласная фактура' },
      { ...item('top-1', 'Верх', 'белый'), custom_name: 'Базовая рубашка' },
      { ...item('top-2', 'Верх', 'серый'), custom_name: 'Базовый джемпер' },
      { ...item('bottom-1', 'Низ', 'чёрный'), custom_name: 'Прямые брюки' },
      { ...item('bottom-2', 'Низ', 'синий'), custom_name: 'Прямые джинсы' },
      item('shoes-1', 'Обувь', 'чёрный'), item('shoes-2', 'Обувь', 'белый'),
    ], { occasion: 'Прогулка', weather: 'Холодно', style: 'Повседневный' }, 3)

    expect(results.some((result) => result.items.some((candidate) => candidate.category === 'Платье'))).toBe(false)
    expect(results.some((result) => result.items.some((candidate) => candidate.category === 'Верх') && result.items.some((candidate) => candidate.category === 'Низ'))).toBe(true)
  })

  it('rotates all outfit roles instead of repeating the same top, shoes and bag', () => {
    const results = recommendOutfits([
      item('top-1', 'Верх', 'бордовый'), item('top-2', 'Верх', 'молочный'), item('top-3', 'Верх', 'синий'),
      item('bottom-1', 'Низ', 'чёрный'), item('bottom-2', 'Низ', 'бежевый'), item('bottom-3', 'Низ', 'серый'),
      item('shoe-1', 'Обувь', 'чёрный'), item('shoe-2', 'Обувь', 'бордовый'), item('shoe-3', 'Обувь', 'молочный'),
      item('bag-1', 'Сумка', 'чёрный'), item('bag-2', 'Сумка', 'коричневый'), item('bag-3', 'Сумка', 'серебристый'),
    ], { occasion: 'Университет', weather: 'Тепло', style: 'Повседневный' }, 3)

    expect(results).toHaveLength(3)
    for (let index = 0; index < results.length; index += 1) {
      for (let other = index + 1; other < results.length; other += 1) {
        const shared = results[index].items.filter((candidate) => results[other].items.some((item) => item.id === candidate.id))
        expect(shared.length).toBeLessThanOrEqual(1)
      }
    }
  })

  it('offers skirt and trousers as different variants instead of discarding the skirt in cool weather', () => {
    const results = recommendOutfits([
      item('top', 'Верх', 'молочный'),
      { ...item('skirt', 'Низ', 'черный', 'Нарядный', 2), subcategory: 'Юбка' },
      item('trousers', 'Низ', 'серый', 'Повседневный', 3),
      { ...item('boots', 'Обувь', 'черный', 'Повседневный', 4), subcategory: 'Ботинки' },
    ], { occasion: 'Прогулка', weather: 'Прохладно', style: 'Повседневный' }, 2)

    const silhouettes = results.map((result) => result.items.find((candidate) => candidate.category === 'Низ')?.id)
    expect(silhouettes).toContain('skirt')
    expect(silhouettes).toContain('trousers')
  })

  it('rotates the morning outfit away from recently sent combinations', () => {
    const candidates = [
      { items: [item('top-1', 'Верх', 'белый'), item('bottom-1', 'Низ', 'черный')], reason: '', score: 10 },
      { items: [item('top-2', 'Верх', 'серый'), item('bottom-2', 'Низ', 'синий')], reason: '', score: 9 },
    ]
    const picked = pickDailyOutfit(candidates, [['top-1', 'bottom-1']], new Date('2026-11-27T08:00:00Z'))
    expect(picked?.items.map((candidate) => candidate.id).sort()).toEqual(['bottom-2', 'top-2'])
  })

  it('keeps daily Telegram selection stable for a day and rotates it on the next day', () => {
    const candidates = [
      { items: [item('top-a', 'Верх', 'белый'), item('bottom-a', 'Низ', 'черный')], reason: '', score: 10 },
      { items: [item('top-b', 'Верх', 'серый'), item('bottom-b', 'Низ', 'синий')], reason: '', score: 9 },
      { items: [item('top-c', 'Верх', 'бордовый'), item('bottom-c', 'Низ', 'бежевый')], reason: '', score: 8 },
    ]
    const first = pickDailyOutfit(candidates, [], new Date('2026-12-01T12:00:00+03:00'))
    const sameDay = pickDailyOutfit(candidates, [], new Date('2026-12-01T12:00:00+03:00'))
    const nextDay = pickDailyOutfit(candidates, [[...first!.items.map((item) => item.id)]], new Date('2026-12-02T12:00:00+03:00'))

    expect(nextDay?.items.map((item) => item.id)).not.toEqual(first?.items.map((item) => item.id))
    expect(sameDay?.items.map((item) => item.id)).toEqual(first?.items.map((item) => item.id))
  })

  it('excludes unavailable items and learns from ratings', () => {
    const unavailable = { ...item('top-best', 'Верх', 'белый'), availability: 'laundry' as const }
    const [result] = recommendOutfits([
      unavailable,
      item('top-liked', 'Верх', 'серый'),
      item('top-other', 'Верх', 'красный'),
      item('bottom', 'Низ', 'черный'),
    ], { occasion: 'На каждый день', weather: 'Прохладно', style: 'Повседневный' }, 1, { 'top-liked': 5 })

    expect(result.items.map((candidate) => candidate.id)).toContain('top-liked')
    expect(result.items.map((candidate) => candidate.id)).not.toContain('top-best')
  })

  it('replaces one item with another item from the same category', () => {
    const wardrobe = [item('top-1', 'Верх', 'белый'), item('top-2', 'Верх', 'серый'), item('bottom', 'Низ', 'черный')]
    const request = { occasion: 'На каждый день' as const, weather: 'Прохладно' as const, style: 'Повседневный' }
    const result = recommendOutfits(wardrobe, request, 1)[0]
    const replaced = replaceOutfitItem(wardrobe, result, 'top-1', request)

    expect(replaced.items.map((candidate) => candidate.id)).toContain('top-2')
  })

  it('builds a unique packing list from compatible outfits', () => {
    const packed = buildPackingList([
      item('top-1', 'Верх', 'белый'), item('top-2', 'Верх', 'серый'),
      item('bottom-1', 'Низ', 'черный'), item('bottom-2', 'Низ', 'синий'),
      item('shoes', 'Обувь', 'белый'),
    ], { occasion: 'На каждый день', weather: 'Тепло', style: 'Повседневный' }, 3)

    expect(new Set(packed.map((candidate) => candidate.id)).size).toBe(packed.length)
    expect(packed.length).toBeGreaterThanOrEqual(3)
  })

  it('builds an outfit around a dress without requiring a top and bottom', () => {
    const [result] = recommendOutfits([
      item('dress', 'Платье', 'черный', 'Нарядный', 2),
      item('shoes', 'Обувь', 'черный', 'Нарядный', 2),
    ], { occasion: 'Праздник / на выход', weather: 'Тепло', style: 'Нарядный' })

    expect(result.items.map((candidate) => candidate.id)).toContain('dress')
  })

  it('keeps dresses competitive and never adds a second top over them', () => {
    const results = recommendOutfits([
      { ...item('dress', 'Платье', 'молочный', 'Нарядный', 3), custom_name: 'Молочное платье' },
      { ...item('shirt', 'Верх', 'голубой', 'Нарядный', 3), layer_role: 'Базовый слой' },
      item('trousers', 'Низ', 'бежевый', 'Нарядный', 3),
      { ...item('cardigan', 'Верх', 'молочный', 'Нарядный', 3), layer_role: 'Второй слой' },
      item('shoes', 'Обувь', 'черный', 'Нарядный', 3),
      item('coat', 'Верхняя одежда', 'бежевый', 'Нарядный', 4),
    ], { occasion: 'Ресторан / свидание', weather: 'Прохладно', style: 'Нарядный' }, 3)

    const dressOutfit = results.find((result) => result.items.some((candidate) => candidate.id === 'dress'))
    expect(dressOutfit).toBeDefined()
    expect(dressOutfit?.items.some((candidate) => candidate.category === 'Верх')).toBe(false)
  })

  it('removes visually duplicated demo variants', () => {
    const [result] = recommendOutfits([
      { ...item('shirt-1', 'Верх', 'голубой', 'Деловой', 2), custom_name: 'Голубая рубашка', layer_role: 'Базовый слой' },
      { ...item('shirt-2', 'Верх', 'голубой', 'Деловой', 2), custom_name: 'Голубая рубашка · вариант 8', layer_role: 'Второй слой' },
      item('trousers', 'Низ', 'бежевый', 'Деловой', 2),
      item('shoes', 'Обувь', 'коричневый', 'Деловой', 2),
    ], { occasion: 'Деловое выступление', weather: 'Прохладно', style: 'Деловой' })

    expect(result.items.filter((candidate) => candidate.custom_name?.startsWith('Голубая рубашка'))).toHaveLength(1)
  })

  it('does not repeat a rejected combination', () => {
    const wardrobe = [
      item('top-1', 'Верх', 'белый'), item('top-2', 'Верх', 'серый'),
      item('bottom-1', 'Низ', 'черный'), item('bottom-2', 'Низ', 'синий'),
    ]
    const [result] = recommendOutfits(wardrobe, { occasion: 'На каждый день', weather: 'Тепло', style: 'Повседневный' }, 1, {
      itemScores: {}, rejectedCombos: [['top-1', 'bottom-1']],
    })

    expect(result.items.map((candidate) => candidate.id).sort()).not.toEqual(['bottom-1', 'top-1'])
  })

  it('keeps beach outfits light and focused on swimwear', () => {
    const swimsuit = { ...item('swimsuit', 'Купальник', 'бирюзовый', 'Спортивный', 1), subcategory: 'Раздельный купальник' }
    const [result] = recommendOutfits([
      swimsuit,
      { ...item('jacket', 'Верхняя одежда', 'синий', 'Повседневный', 4), subcategory: 'Куртка' },
      { ...item('hoodie', 'Верх', 'серый', 'Повседневный', 4), layer_role: 'Второй слой' },
      item('dress', 'Платье', 'белый', 'Нарядный', 1),
    ], { occasion: 'Пляж / бассейн', weather: 'Тепло', style: 'Отпускной' })

    expect(result.items.map((candidate) => candidate.id)).toEqual(['swimsuit'])
  })

  it('allows beach accessories but never a scarf', () => {
    const results = recommendOutfits([
      { ...item('swimsuit', 'Купальник', 'коралловый', 'Отпускной', 1), subcategory: 'Раздельный купальник' },
      { ...item('sandals', 'Обувь', 'бежевый', 'Отпускной', 1), subcategory: 'Сандалии' },
      { ...item('coverup', 'Верх', 'белый', 'Отпускной', 1), subcategory: 'Пляжная накидка' },
      { ...item('bag', 'Сумка', 'бежевый', 'Отпускной', 1), subcategory: 'Пляжная сумка' },
      { ...item('glasses', 'Аксессуар', 'черный', 'Отпускной', 1), subcategory: 'Очки' },
      { ...item('scarf', 'Аксессуар', 'бордовый', 'Повседневный', 4), subcategory: 'Шарф' },
    ], { occasion: 'Пляж / бассейн', weather: 'Тепло', style: 'Отпускной' })

    expect(results.some((result) => result.items.some((candidate) => candidate.id === 'sandals'))).toBe(true)
    expect(results.flatMap((result) => result.items.map((candidate) => candidate.id))).not.toContain('scarf')
  })

  it('handles a large wardrobe without generating excessive combinations', () => {
    const wardrobe = Array.from({ length: 60 }, (_, index) => item(
      `item-${index}`,
      index % 3 === 0 ? 'Верх' : index % 3 === 1 ? 'Низ' : 'Обувь',
      index % 2 ? 'черный' : 'белый',
    ))
    const started = performance.now()
    expect(recommendOutfits(wardrobe, { occasion: 'На каждый день', weather: 'Прохладно', style: 'Повседневный' })).toHaveLength(3)
    expect(performance.now() - started).toBeLessThan(500)
  })

  it('keeps training outfits sporty and removes visual duplicates', () => {
    const duplicatePhoto = 'https://example.com/hoodie.png'
    const [result] = recommendOutfits([
      { ...item('hoodie-1', 'Верх', 'серый', 'Спортивный'), photo_url: duplicatePhoto },
      { ...item('hoodie-2', 'Верх', 'серый', 'Спортивный'), photo_url: `${duplicatePhoto}?signed=1`, layer_role: 'Второй слой' },
      item('leggings', 'Низ', 'черный', 'Спортивный'),
      item('sneakers', 'Обувь', 'серый', 'Спортивный'),
      { ...item('jacket', 'Верхняя одежда', 'черный'), subcategory: 'Косуха' },
      { ...item('belt', 'Аксессуар', 'черный'), subcategory: 'Ремень' },
    ], { occasion: 'Тренировка', weather: 'Прохладно', style: 'Спортивный' })

    expect(result.items.filter((candidate) => candidate.photo_url?.startsWith(duplicatePhoto))).toHaveLength(1)
    expect(result.items.map((candidate) => candidate.id)).not.toContain('jacket')
    expect(result.items.map((candidate) => candidate.id)).not.toContain('belt')
  })

  it('does not put a warm sweater over another warm sweater', () => {
    const results = recommendOutfits([
      { ...item('sweater', 'Верх', 'кремовый', 'Повседневный', 4), subcategory: 'Свитер' },
      { ...item('second-sweater', 'Верх', 'молочный', 'Повседневный', 4), subcategory: 'Свитер', layer_role: 'Второй слой' },
      item('jeans', 'Низ', 'черный', 'Повседневный', 4),
      item('boots', 'Обувь', 'черный', 'Повседневный', 4),
    ], { occasion: 'Прогулка', weather: 'Холодно', style: 'Повседневный' })

    expect(results.every((result) => !result.items.some((candidate) => candidate.id === 'second-sweater'))).toBe(true)
  })

  it('allows explicitly marked training clothes but excludes ordinary clothes', () => {
    const [result] = recommendOutfits([
      { ...item('marked-top', 'Верх', 'белый'), training_suitable: true },
      item('ordinary-top', 'Верх', 'черный'),
      item('sport-bottom', 'Низ', 'черный', 'Спортивный'),
      item('sport-shoes', 'Обувь', 'белый', 'Спортивный'),
    ], { occasion: 'Тренировка', weather: 'Тепло', style: 'Спортивный' })

    expect(result.items.map((candidate) => candidate.id)).toContain('marked-top')
    expect(result.items.map((candidate) => candidate.id)).not.toContain('ordinary-top')
  })

  it('keeps a required available item even when it ranks below the category limit', () => {
    const wardrobe = [
      ...Array.from({ length: 7 }, (_, index) => ({ ...item(`top-${index}`, 'Верх', 'белый'), confidence: 5 - Math.min(index, 4) })),
      item('bottom', 'Низ', 'черный'),
    ]
    const [result] = recommendOutfits(wardrobe, { occasion: 'На каждый день', weather: 'Тепло', style: 'Повседневный', requiredItemId: 'top-6' }, 1)

    expect(result.items.map((candidate) => candidate.id)).toContain('top-6')
  })

  it('prefers a different base from recent daily outfits', () => {
    const candidates = [
      { items: [item('top-old', 'Верх', 'белый'), item('bottom-old', 'Низ', 'черный')], score: 10, reason: '' },
      { items: [item('top-new', 'Верх', 'синий'), item('bottom-new', 'Низ', 'серый')], score: 8, reason: '' },
    ]
    const result = pickDailyOutfit(candidates, [['top-old', 'bottom-old']], new Date('2026-11-30T08:00:00Z'))

    expect(result?.items.map((candidate) => candidate.id)).toEqual(['top-new', 'bottom-new'])
  })
})
