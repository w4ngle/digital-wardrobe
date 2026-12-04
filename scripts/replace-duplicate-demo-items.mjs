import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { slugs } from './crop-demo-v3.mjs'

const names = [
  'Белая свободная льняная рубашка','Вишнёвая майка без рукавов','Бирюзовый удлинённый блейзер','Лавандовый кардиган на пуговицах',
  'Шоколадные широкие брюки с защипами','Светло-голубые джинсовые шорты','Изумрудная плиссированная юбка','Чёрная строгая мини-юбка',
  'Белые кожаные низкие кеды','Плетёные песочные сандалии','Тёмно-синие балетки с бантом','Бордовые ботильоны на каблуке',
  'Коралловый слитный купальник','Тёмно-синие леггинсы для тренировки','Молочная сумка-мешок','Серебряные серьги-кольца',
  'Синяя блузка без рукавов','Терракотовый свитер крупной вязки','Чёрная облегающая водолазка','Молочная укороченная джинсовка',
  'Белая хлопковая ярусная юбка','Рыжие вельветовые широкие брюки','Тёмно-синие джинсы с контрастной строчкой','Сиреневые шорты для бега',
  'Чёрные босоножки на тонком каблуке','Серые сетчатые кроссовки для бега','Оливковые треккинговые ботинки','Песочные эспадрильи',
  'Тёмно-синий слитный купальник','Чёрная компактная сумка через плечо','Бордовый шёлковый платок','Часы из розового золота',
  'Фисташковое хлопковое поло','Бордовый облегающий лонгслив','Розовая кружевная блузка','Графитовая зипка с капюшоном',
  'Бежевые льняные кюлоты','Тёмно-синяя плиссированная мини-юбка','Светло-зелёные брюки карго','Молочная вязаная юбка макси',
  'Красные балетки с бантом','Белые высокие парусиновые кеды','Коричневые кожаные лоферы','Чёрные утеплённые зимние ботинки',
  'Бирюзовый раздельный купальник','Соломенная пляжная сумка','Тонкий чёрный ремень с пряжкой','Белая хлопковая кепка',
  'Жёлтая льняная рубашка','Оливковый жилет с карманами','Тельняшка в синюю полоску','Сиреневый топ на запах',
  'Красная атласная юбка макси','Выцветшие чёрные джинсовые шорты','Кремовые шорты бермуды','Тёмно-зелёные прямые брюки',
  'Серебристые сандалии','Розовые кроссовки для бега','Карамельные замшевые сапоги','Белые остроносые лодочки',
  'Фиолетовое платье для тенниса','Тёмно-синий дождевик с капюшоном','Шоколадный кожаный портфель','Голубой шёлковый шейный платок',
  'Кремовый кашемировый кардиган','Ярко-синий укороченный топ','Рыжий льняной блейзер','Чёрная полупрозрачная блузка','Оливковые спортивные джоггеры','Малиновая плиссированная юбка','Светло-бежевые широкие джинсы',
]
if (names.length !== slugs.length) throw new Error('Catalog metadata and images differ in size')

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const normalize = (name) => name.toLowerCase().replace(/[^а-яёa-z0-9]+/giu, ' ').trim()
const { data: all, error } = await admin.from('items').select('*').order('created_at', { ascending: false })
if (error) throw error
const seenNames = new Set()
const seenPhotos = new Set()
const duplicates = []
for (const item of all) {
  if (item.ai_meta?.demo !== true) continue
  const name = `${item.category}|${item.subcategory || ''}|${normalize((item.custom_name || item.description || item.subcategory || item.category).replace(/· вариант \d+$/u, ''))}`
  const photo = item.photo_url?.split('?')[0] || ''
  if (seenNames.has(name) || (photo && seenPhotos.has(photo))) duplicates.push(item)
  else { seenNames.add(name); if (photo) seenPhotos.add(photo) }
}
const completed = new Set(all.filter((item) => item.ai_meta?.source === 'catalog-v3').map((item) => item.custom_name))
const pending = names.map((name, index) => ({ name, index })).filter(({ name }) => !completed.has(name))
if (duplicates.length !== pending.length || completed.size + pending.length !== 71) throw new Error(`Expected ${pending.length} duplicate records, found ${duplicates.length}. No changes made.`)
const forbiddenNames = new Set(all.map((item) => normalize(item.custom_name || item.description || '')))
const collisions = pending.filter(({ name }) => forbiddenNames.has(normalize(name))).map(({ name }) => name)
if (collisions.length) throw new Error(`Existing demo names: ${collisions.join('; ')}`)

function properties(index) {
  const slug = slugs[index]
  const cell = index % 16
  const category = cell < 4 ? (['blazer','jacket','raincoat'].some((word) => slug.includes(word)) ? 'Верхняя одежда' : 'Верх')
    : cell < 8 ? 'Низ' : cell < 12 ? 'Обувь'
      : /swimsuit|bikini/.test(slug) ? 'Купальник' : /tennis-dress/.test(slug) ? 'Платье'
        : /raincoat/.test(slug) ? 'Верхняя одежда' : /bag|tote|satchel/.test(slug) ? 'Сумка' : 'Аксессуар'
  const training = /sport-leggings|running-shorts|running-sneakers|pink-running-shoes|tennis-dress|athletic-joggers/.test(slug)
  const style = training ? 'Спортивный' : /blazer|tailored|trousers|loafers|pointed-pumps|satchel/.test(slug) ? 'Деловой'
    : /evening|lace|silk|satin|heels|sheer|earrings|watch/.test(slug) ? 'Нарядный' : 'Повседневный'
  const season = /swimsuit|bikini|linen|shorts|sandals|espadrilles|straw-beach|tennis-dress/.test(slug) ? 'Лето'
    : /snow-boots|cashmere|knit-sweater/.test(slug) ? 'Зима'
      : /jacket|blazer|boots|raincoat|cardigan|hoodie/.test(slug) ? 'Демисезон' : 'Всесезонное'
  const warmth = season === 'Зима' ? 5 : season === 'Лето' ? 1 : season === 'Демисезон' ? 3 : 2
  const formality = style === 'Нарядный' ? 4 : style === 'Деловой' ? 4 : style === 'Спортивный' ? 1 : 2
  const name = names[index]
  const colors = { white: 'Белый', cherry: 'Вишнёвый', teal: 'Бирюзовый', lavender: 'Лавандовый', chocolate: 'Шоколадный', blue: 'Голубой', emerald: 'Изумрудный', black: 'Чёрный', tan: 'Бежевый', navy: 'Тёмно-синий', burgundy: 'Бордовый', coral: 'Коралловый', cream: 'Молочный', silver: 'Серебристый', cobalt: 'Синий', orange: 'Оранжевый', rust: 'Рыжий', indigo: 'Тёмно-синий', lilac: 'Сиреневый', gray: 'Серый', olive: 'Оливковый', rose: 'Розовый', pistachio: 'Зелёный', pink: 'Розовый', charcoal: 'Графитовый', beige: 'Бежевый', green: 'Зелёный', ivory: 'Молочный', red: 'Красный', brown: 'Коричневый', turquoise: 'Бирюзовый', straw: 'Бежевый', narrow: 'Чёрный', yellow: 'Жёлтый', breton: 'Синий', mauve: 'Сиреневый', faded: 'Чёрный', forest: 'Зелёный', metallic: 'Серебристый', camel: 'Карамельный', purple: 'Фиолетовый', pale: 'Бежевый', light: 'Голубой', knitted: 'Горчичный', raspberry: 'Малиновый' }
  const color = colors[slug.split('-')[0]] || 'Разноцветный'
  const subcategory = category === 'Низ' ? (/юбка/.test(name.toLowerCase()) ? 'Юбка' : /шорт|бермуд/.test(name.toLowerCase()) ? 'Шорты' : /джинс/.test(name.toLowerCase()) ? 'Джинсы' : 'Брюки')
    : category === 'Верх' ? (/кардиган/.test(name.toLowerCase()) ? 'Кардиган' : /свитер/.test(name.toLowerCase()) ? 'Свитер' : /зипка/.test(name.toLowerCase()) ? 'Зипка' : /блузка/.test(name.toLowerCase()) ? 'Блузка' : /рубашка/.test(name.toLowerCase()) ? 'Рубашка' : /лонгслив|водолазка|тельняшка/.test(name.toLowerCase()) ? 'Лонгслив' : 'Топ')
      : category === 'Обувь' ? (/сапог/.test(name.toLowerCase()) ? 'Сапоги' : /ботин|ботильон/.test(name.toLowerCase()) ? 'Ботинки' : /кроссов/.test(name.toLowerCase()) ? 'Кроссовки' : /балет/.test(name.toLowerCase()) ? 'Балетки' : /кед/.test(name.toLowerCase()) ? 'Кеды' : /лофер/.test(name.toLowerCase()) ? 'Лоферы' : /лодоч/.test(name.toLowerCase()) ? 'Туфли' : 'Сандалии')
        : category === 'Верхняя одежда' ? (/дождевик/.test(name.toLowerCase()) ? 'Дождевик' : /джинсов/.test(name.toLowerCase()) ? 'Джинсовка' : 'Жакет') : category
  const length = category === 'Платье' || subcategory === 'Юбка' ? (/макси/.test(name.toLowerCase()) ? 'Макси' : /мини/.test(name.toLowerCase()) ? 'Мини' : 'Миди') : null
  const layer_role = category === 'Верхняя одежда' ? 'Верхняя одежда' : category === 'Верх' ? (/кардиган|свитер|зипка|жилет/.test(name.toLowerCase()) ? 'Второй слой' : 'Базовый слой') : 'Самостоятельная вещь'
  return { category, subcategory, color, season, style, warmth, formality, length, layer_role, fit: ['Верх','Низ','Платье','Купальник','Верхняя одежда'].includes(category) ? 'Обычная' : null, pattern: /полоску/.test(name.toLowerCase()) ? 'Полоска' : 'Однотонная', comfort: 4, confidence: 4, needs_underlayer: /полупрозрачная/.test(name.toLowerCase()), rain_safe: /дождевик|резиновые|зимние ботинки/.test(name.toLowerCase()), ai_meta: { demo: true, source: 'catalog-v3', training_suitable: training } }
}

for (let offset = 0; offset < pending.length; offset++) {
  const { index } = pending[offset]
  const path = `demo-extra/catalog-v3-${slugs[index]}.png`
  const bytes = await readFile(`public/demo-items/catalog-v3-${slugs[index]}.png`)
  const { error: uploadError } = await admin.storage.from('wardrobe-items').upload(path, bytes, { contentType: 'image/png', upsert: true })
  if (uploadError) throw uploadError
  const { error: updateError } = await admin.from('items').update({ ...properties(index), custom_name: names[index], description: names[index], photo_url: path }).eq('id', duplicates[offset].id)
  if (updateError) throw updateError
  console.log(`${completed.size + offset + 1}/71 ${names[index]}`)
}
for (let index = 0; index < names.length; index++) {
  if (!completed.has(names[index])) continue
  const { error: updateError } = await admin.from('items').update(properties(index)).eq('custom_name', names[index]).eq('ai_meta->>source', 'catalog-v3')
  if (updateError) throw updateError
}
