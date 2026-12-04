import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const repairs = [
  ['2ffe9c65-8411-49d3-b195-bf98c7097477.png', 5, 8, 'catalog-v3-yellow-rain-boots', 'Жёлтые резиновые сапоги', 'Обувь', 'Сапоги', 'Жёлтый', 'Демисезон', 'Повседневный', 3, 2, 'Самостоятельная вещь', true, false],
  ['fd49dc63-a9c1-41fa-86b4-4a63dd6f4221.png', 5, 13, 'catalog-v3-blue-quilted-jacket', 'Голубая стёганая куртка', 'Верхняя одежда', 'Куртка', 'Голубой', 'Демисезон', 'Повседневный', 3, 2, 'Верхняя одежда', false, false],
  ['de99c353-988b-4351-a33f-4e80f64aaa1d.png', 5, 7, 'catalog-v3-lilac-tailored-trousers', 'Лиловые костюмные брюки', 'Низ', 'Брюки', 'Лиловый', 'Всесезонное', 'Деловой', 2, 4, 'Самостоятельная вещь', false, false],
  ['db15f12c-6068-4cfa-af33-09b41259d736.png', 5, 15, 'catalog-v3-mustard-beanie', 'Горчичная вязаная шапка', 'Аксессуар', 'Головной убор', 'Горчичный', 'Зима', 'Повседневный', 4, 1, 'Самостоятельная вещь', false, false],
  ['9e93e7d8-2003-4ba8-a081-332967e2746c.png', 5, 9, 'catalog-v3-chocolate-platform-sandals', 'Шоколадные босоножки на платформе', 'Обувь', 'Босоножки', 'Шоколадный', 'Лето', 'Повседневный', 1, 3, 'Самостоятельная вещь', false, false],
  ['c270beb1-b268-40d9-a54c-6f9c67c1cb5c.png', 6, 6, 'catalog-v3-white-windbreaker', 'Белая спортивная ветровка', 'Верхняя одежда', 'Ветровка', 'Белый', 'Демисезон', 'Спортивный', 2, 1, 'Верхняя одежда', true, true],
  ['b1cd19b6-754c-4500-928c-67eb65ebb8b4.png', 6, 7, 'catalog-v3-indigo-denim-maxi-skirt', 'Тёмно-синяя джинсовая юбка макси', 'Низ', 'Юбка', 'Тёмно-синий', 'Всесезонное', 'Повседневный', 3, 2, 'Самостоятельная вещь', false, false],
  ['09ae3eb7-a320-4bec-bd9c-b35508184803.png', 6, 5, 'catalog-v3-pink-linen-shirt', 'Розовая льняная рубашка', 'Верх', 'Рубашка', 'Розовый', 'Лето', 'Повседневный', 1, 2, 'Базовый слой', false, false],
  ['91082518-18d0-4538-a654-a8fb999236ae.png', 5, 10, 'catalog-v3-green-canvas-sneakers', 'Зелёные парусиновые кеды', 'Обувь', 'Кеды', 'Зелёный', 'Лето', 'Повседневный', 1, 2, 'Самостоятельная вещь', false, false],
  ['3a86985a-7e1e-4916-8709-a74d089a2b94.png', 6, 11, 'catalog-v3-lavender-ribbed-tank', 'Лавандовая майка в рубчик', 'Верх', 'Майка', 'Лавандовый', 'Лето', 'Повседневный', 1, 2, 'Базовый слой', false, false],
  ['1c426193-fafa-486e-a904-fce4fb134f62.png', 6, 0, 'catalog-v3-cream-puffer-vest', 'Молочный утеплённый жилет', 'Верх', 'Жилет', 'Молочный', 'Демисезон', 'Повседневный', 4, 2, 'Второй слой', false, false],
  ['35f33ddb-343e-4136-af69-608e12573201.png', 6, 1, 'catalog-v3-mauve-leggings', 'Пыльно-розовые леггинсы для спорта', 'Низ', 'Леггинсы', 'Розовый', 'Всесезонное', 'Спортивный', 2, 1, 'Самостоятельная вещь', false, true],
  ['d5d5536f-df6a-46d7-b66b-1b1563ca6c0c.png', 5, 11, 'catalog-v3-red-patent-loafers', 'Винные лаковые лоферы', 'Обувь', 'Лоферы', 'Бордовый', 'Демисезон', 'Нарядный', 2, 4, 'Самостоятельная вещь', false, false],
  ['4ed3de11-42b4-4d39-8052-d623a40056d6.png', 6, 15, 'catalog-v3-cream-beanie', 'Молочная шапка крупной вязки', 'Аксессуар', 'Головной убор', 'Молочный', 'Зима', 'Повседневный', 4, 2, 'Самостоятельная вещь', false, false],
]

const admin = process.argv.includes('--apply')
  ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
  : null

for (const [oldPath, sheet, cell, slug, name, category, subcategory, color, season, style, warmth, formality, layer_role, rain_safe, training] of repairs) {
  const source = `public/demo-items/catalog-v3-sheet-${sheet}.png`
  const { width, height } = await sharp(source).metadata()
  if (!width || !height) throw new Error(`Missing sheet ${sheet}`)
  const x = cell % 4
  const y = Math.floor(cell / 4)
  const left = Math.round(width * x / 4) + 4
  const top = Math.round(height * y / 4) + (sheet === 5 && y === 2 ? 30 : 4)
  const crop = { left, top, width: Math.round(width * (x + 1) / 4) - left - 4, height: Math.round(height * (y + 1) / 4) - top - (sheet === 5 && y === 2 ? 22 : 8) }
  const output = `public/demo-items/${slug}`
  await sharp(source).extract(crop).png().toFile(`${output}.png`)
  await sharp(source).extract(crop).webp({ quality: 85 }).toFile(`${output}.webp`)
  if (!admin) continue
  const newPath = `demo-extra/${slug}.png`
  const { data: item, error: lookupError } = await admin.from('items').select('id').eq('photo_url', oldPath).eq('ai_meta->>demo', 'true').maybeSingle()
  if (lookupError) throw lookupError
  if (!item) {
    const { data: done } = await admin.from('items').select('id').eq('photo_url', newPath).maybeSingle()
    if (!done) throw new Error(`Demo item missing: ${oldPath}`)
  }
  const { error: uploadError } = await admin.storage.from('wardrobe-items').upload(newPath, await readFile(`${output}.png`), { contentType: 'image/png', upsert: true })
  if (uploadError) throw uploadError
  if (item) {
    const { error: updateError } = await admin.from('items').update({ photo_url: newPath, custom_name: name, description: name, category, subcategory, color, season, style, warmth, formality, layer_role, length: subcategory === 'Юбка' ? 'Макси' : null, fit: ['Верх', 'Низ', 'Верхняя одежда'].includes(category) ? 'Обычная' : null, pattern: 'Однотонная', rain_safe, ai_meta: { demo: true, source: 'catalog-v3', training_suitable: training } }).eq('id', item.id)
    if (updateError) throw updateError
  }
  console.log(name)
}
console.log(`Checked ${repairs.length} legacy demo images`)
