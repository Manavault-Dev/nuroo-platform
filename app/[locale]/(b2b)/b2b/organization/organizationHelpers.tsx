'use client'

import { type CSSProperties } from 'react'

export const DEFAULT_IMAGE_POSITION = 50

export const DEFAULT_IMAGE_SCALE = 1

export const IMAGE_SOURCE_PATTERN = /^(https?:\/\/.+|data:image\/.+)$/i

export function valueOrDefault(value: number | null | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function imageCropStyle(
  x: number | null | undefined,
  y: number | null | undefined,
  scale: number | null | undefined
): CSSProperties {
  const cropX = valueOrDefault(x, DEFAULT_IMAGE_POSITION)
  const cropY = valueOrDefault(y, DEFAULT_IMAGE_POSITION)
  const cropScale = valueOrDefault(scale, DEFAULT_IMAGE_SCALE)

  return {
    height: `${cropScale * 100}%`,
    left: `${cropX}%`,
    maxWidth: 'none',
    objectPosition: 'center',
    position: 'absolute',
    top: `${cropY}%`,
    transform: `translate(-${cropX}%, -${cropY}%)`,
    width: `${cropScale * 100}%`,
  }
}

export function isValidImageSource(value: string) {
  return IMAGE_SOURCE_PATTERN.test(value.trim())
}

export function CropControl({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs font-medium text-gray-500">
        <span>{label}</span>
        <span className="font-mono text-gray-400">
          {step < 1 ? value.toFixed(2) : Math.round(value)}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-primary-600"
      />
    </label>
  )
}
