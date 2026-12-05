'use client'

import { CATEGORIES, SEASONS, STYLES } from '@/lib/taxonomy'

type ItemFiltersProps = {
  category: string
  season: string
  style: string
  onCategoryChange: (value: string) => void
  onSeasonChange: (value: string) => void
  onStyleChange: (value: string) => void
  onReset: () => void
}

export default function ItemFilters({
  category,
  season,
  style,
  onCategoryChange,
  onSeasonChange,
  onStyleChange,
  onReset
}: ItemFiltersProps) {
  const hasFilters = category || season || style

  return (
    <section className="mb-8">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-serif text-2xl font-normal text-[#262821]">Категории</h2>
        {hasFilters && (
          <button
            onClick={onReset}
            className="text-sm font-semibold underline underline-offset-4 text-[#526050]"
          >
            Сбросить
          </button>
        )}
      </div>

      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0">
        {['', ...CATEGORIES].map((cat) => (
          <button
            key={cat || 'all'}
            onClick={() => onCategoryChange(cat)}
            className={`shrink-0 min-h-11 rounded-full px-4 py-2.5 text-sm font-semibold transition ${
              category === cat ? 'bg-[#303b2f] text-white' : 'border border-[#cac8bc] bg-transparent text-[#5b6056] hover:border-[#303b2f]'
            }`}
          >
            {cat || 'Все вещи'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="relative">
          <span className="sr-only">Сезон</span>
          <select
            value={season}
            onChange={(e) => onSeasonChange(e.target.value)}
            className="w-full min-h-11 appearance-none rounded-xl border border-[#cac8bc] bg-transparent px-3 py-3 text-sm font-medium text-[#363a32]"
          >
            <option value="">Любой сезон</option>
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="relative">
          <span className="sr-only">Стиль</span>
          <select
            value={style}
            onChange={(e) => onStyleChange(e.target.value)}
            className="w-full min-h-11 appearance-none rounded-xl border border-[#cac8bc] bg-transparent px-3 py-3 text-sm font-medium text-[#363a32]"
          >
            <option value="">Любой стиль</option>
            {STYLES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  )
}
