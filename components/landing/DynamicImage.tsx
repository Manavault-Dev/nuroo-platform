'use client'

import Image from 'next/image'

export function DynamicImage({
  src,
  alt,
  fallback,
  className,
}: {
  src?: string | null
  alt: string
  fallback: string
  className?: string
}) {
  const imageSrc = src || fallback

  if (imageSrc.startsWith('/')) {
    return <Image src={imageSrc} alt={alt} fill className={className} sizes="480px" />
  }

  return (
    <img src={imageSrc} alt={alt} className={`h-full w-full ${className ?? ''}`} loading="lazy" />
  )
}
