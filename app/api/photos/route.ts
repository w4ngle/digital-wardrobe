import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { hasOwnerSession } from '@/lib/telegram-auth'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { looksLikeSupportedImage } from '@/lib/image-file'
import sharp from 'sharp'

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
}

export async function POST(request: NextRequest) {
  if (!await hasOwnerSession()) return NextResponse.json({ error: 'Добавлять фотографии может только владелица' }, { status: 403 })

  const formData = await request.formData()
  const file = formData.get('photo')
  if (!(file instanceof File) || !extensions[file.type] || file.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: 'Нужна фотография до 8 МБ' }, { status: 400 })
  }
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (!looksLikeSupportedImage(header, file.type)) return NextResponse.json({ error: 'Файл не похож на фотографию' }, { status: 400 })
  try {
    const metadata = await sharp(Buffer.from(await file.arrayBuffer())).metadata()
    if (!metadata.width || !metadata.height || metadata.width < 64 || metadata.height < 64 || metadata.width * metadata.height > 40_000_000) {
      return NextResponse.json({ error: 'Размер изображения не подходит' }, { status: 400 })
    }
  } catch {
    return NextResponse.json({ error: 'Не удалось прочитать изображение' }, { status: 400 })
  }

  const path = `${randomUUID()}.${extensions[file.type]}`
  const { error } = await getSupabaseAdmin().storage.from('wardrobe-items').upload(path, file, {
    contentType: file.type,
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ path }, { status: 201 })
}
