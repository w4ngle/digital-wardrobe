import { ImgHTMLAttributes, useState } from 'react'

type FastImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'alt'> & { alt: string }

export default function FastImage(props: FastImageProps) {
  const { alt, ...imageProps } = props
  const [failed, setFailed] = useState(false)
  if (failed) return <div role="img" aria-label={`${alt}: фото недоступно`} className="flex h-full w-full items-center justify-center bg-[#e9e4db] text-xs text-[#6f6a61]">Фото недоступно</div>
  // Native lazy loading works with temporary signed Supabase URLs without extra image-proxy requests.
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} {...imageProps} />
}
