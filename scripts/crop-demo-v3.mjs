import sharp from 'sharp'

export const slugs = [
  'white-linen-shirt','cherry-sleeveless-top','teal-blazer','lavender-cardigan','chocolate-wide-trousers','blue-denim-shorts','emerald-pleated-skirt','black-tailored-mini','white-leather-sneakers','tan-woven-sandals','navy-ballet-flats','burgundy-ankle-boots','coral-one-piece-swimsuit','navy-sport-leggings','cream-bucket-bag','silver-hoop-earrings',
  'cobalt-sleeveless-blouse','orange-knit-sweater','black-fitted-turtleneck','cream-denim-jacket','white-cotton-midi-skirt','rust-corduroy-trousers','indigo-straight-jeans','lilac-running-shorts','black-evening-heels','gray-running-sneakers','olive-hiking-boots','tan-espadrilles','navy-one-piece-swimsuit','black-crossbody-bag','burgundy-silk-scarf','rose-gold-watch',
  'pistachio-polo','burgundy-long-sleeve','pink-lace-blouse','charcoal-zip-hoodie','beige-linen-culottes','navy-pleated-mini','green-cargo-pants','ivory-knit-maxi-skirt','red-ballet-flats','white-canvas-high-tops','brown-leather-loafers','black-snow-boots','turquoise-bikini','straw-beach-tote','narrow-black-belt','white-baseball-cap',
  'yellow-linen-blouse','olive-utility-vest','breton-striped-shirt','mauve-wrap-top','red-satin-maxi-skirt','black-denim-shorts','cream-bermuda-shorts','forest-straight-trousers','silver-sandals','pink-running-shoes','camel-knee-boots','white-pointed-pumps','purple-tennis-dress','navy-raincoat','chocolate-satchel','blue-silk-neckerchief',
  'cream-cashmere-cardigan','cobalt-crop-tank','rust-linen-blazer','black-sheer-blouse','olive-athletic-joggers','raspberry-pleated-skirt','pale-beige-wide-jeans',
]

if (process.argv[1]?.endsWith('crop-demo-v3.mjs')) for (let index = 0; index < slugs.length; index++) {
  const sheet = Math.floor(index / 16) + 1
  const cell = index % 16
  const source = `public/demo-items/catalog-v3-sheet-${sheet}.png`
  const { width, height } = await sharp(source).metadata()
  if (!width || !height) throw new Error(`Missing dimensions: ${source}`)
  const left = Math.round(width * (cell % 4) / 4) + 4
  const right = Math.round(width * ((cell % 4) + 1) / 4) - 4
  const top = Math.round(height * Math.floor(cell / 4) / 4) + 4
  const bottom = Math.round(height * (Math.floor(cell / 4) + 1) / 4) - 4
  await sharp(source).extract({ left, top, width: right - left, height: bottom - top }).png().toFile(`public/demo-items/catalog-v3-${slugs[index]}.png`)
  await sharp(source).extract({ left, top, width: right - left, height: bottom - top }).webp({ quality: 85 }).toFile(`public/demo-items/catalog-v3-${slugs[index]}.webp`)
}
console.log(`Cropped ${slugs.length} unique demo images`)
