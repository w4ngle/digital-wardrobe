import { describe, expect, it } from 'vitest'
import { buildCatalog } from './catalog'
import { validateOutfit } from './validate-outfit'
import { Item } from '../supabase'

const base = { color: 'черный', season: 'Демисезон', warmth: 3, formality: 2, photo_url: null, created_at: '2026-01-01T00:00:00Z' }
const item = (id: string, category: string, style: string, ai_meta?: Record<string, unknown>): Item => ({ id, category, style, ai_meta, ...base })

describe('outfit validation', () => {
  it('passes an explicitly training-suitable item through catalog validation', () => {
    const catalog = buildCatalog([
      item('top', 'Верх', 'Повседневный', { training_suitable: true }),
      item('bottom', 'Низ', 'Спортивный'),
      item('shoes', 'Обувь', 'Спортивный'),
    ])

    expect(validateOutfit(catalog, undefined, { occasion: 'Тренировка', style: 'Спортивный' })).toEqual([])
  })

  it('keeps sports clothing out of ordinary outfits but permits swimwear at the beach', () => {
    const ordinary = buildCatalog([
      item('top', 'Верх', 'Спортивный'),
      item('bottom', 'Низ', 'Повседневный'),
      item('shoes', 'Обувь', 'Повседневный'),
    ])
    expect(validateOutfit(ordinary, undefined, { occasion: 'На каждый день', style: 'Повседневный' }).map((error) => error.code)).toContain('sports_in_ordinary_outfit')
    const beach = buildCatalog([item('swim', 'Купальник', 'Спортивный'), item('bag', 'Сумка', 'Повседневный')])
    expect(validateOutfit(beach, undefined, { occasion: 'Пляж / бассейн', style: 'Повседневный' }).map((error) => error.code)).not.toContain('sports_in_ordinary_outfit')
  })
})
