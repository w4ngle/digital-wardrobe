import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dailyOutfitCandidates, pickDailyOutfit, recommendOutfits } from '../lib/recommendations'
import type { Item } from '../lib/supabase'

const fixture = 'output/gift-review/catalog/wardrobe-300/catalog.json'
const wardrobe: Item[] = existsSync(fixture)
  ? JSON.parse(readFileSync(fixture, 'utf8')).map((item: Item, index: number) => ({
      ...item, id: String(index), created_at: '2026-01-01', photo_url: null,
    }))
  : []

describe.skipIf(!wardrobe.length)('gift catalog scenarios', () => {
  it.each([-15, -3, 0, 5, 12, 21, 30])('has a complete daily outfit at %i°C', (temperature) => {
    const candidates = dailyOutfitCandidates(wardrobe, temperature)
    expect(candidates.length).toBeGreaterThan(1)
    for (const { items } of candidates) {
      expect(items.some((item) => item.category === 'Обувь')).toBe(true)
      expect(items.every((item) => item.style !== 'Спортивный' && item.style !== 'Нарядный')).toBe(true)
      if (temperature <= 0) expect(items.some((item) => item.category === 'Верхняя одежда')).toBe(true)
    }
  })
  it('rotates consecutive days at the same temperature without ratings', () => {
    const candidates = dailyOutfitCandidates(wardrobe, -8)
    const recent: string[][] = []
    const key = (ids: string[]) => [...ids].sort().join(',')
    for (let day = 1; day <= 14; day++) {
      const chosen = pickDailyOutfit(candidates, recent, new Date(Date.UTC(2026, 0, day)))
      expect(chosen).not.toBeNull()
      const ids = chosen!.items.map((item) => item.id)
      if (recent.length) expect(key(ids)).not.toBe(key(recent[0]))
      recent.unshift(ids)
    }
  })
  it('finds three beach variants with a swimsuit', () => {
    const results = recommendOutfits(wardrobe, { occasion: 'Пляж / бассейн', weather: 'Жарко', style: 'Пляжный' }, 3)
    expect(results).toHaveLength(3)
    for (const result of results) expect(result.items.some((item) => item.category === 'Купальник')).toBe(true)
  })
})
