import type { SanityImageSource } from '@sanity/image-url'
import { urlForImage } from 'lib/sanity.image'
import Image from 'next/image'

interface Props {
  asset: SanityImageSource
  alt: string
  caption?: string
}

export const SanityImage = (props: Props) => {
  const { asset, alt, caption } = props
  const src = urlForImage(asset).width(1600).url()

  return (
    <figure>
      <Image
        src={src}
        width={1600}
        height={900}
        alt={alt}
        sizes="(max-width: 800px) 100vw, 800px"
        style={{ width: '100%', height: 'auto' }}
      />
      {caption && (
        <figcaption className="mt-2 text-center italic text-sm text-gray-500 dark:text-gray-400 text-pretty">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
