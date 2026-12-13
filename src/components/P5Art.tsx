import { useState, type CSSProperties, type ReactNode } from 'react'

/**
 * Renders official art when `src` is present and loads; otherwise children.
 * Failed loads flip to the fallback automatically (per-asset).
 */
export function P5ArtImage({
  src,
  alt = '',
  className,
  children,
}: {
  src: string | null | undefined
  alt?: string
  className?: string
  children?: ReactNode
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showArt = !!src && failedSrc !== src

  if (!showArt) return children != null ? <>{children}</> : null

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      draggable={false}
      onError={() => setFailedSrc(src)}
    />
  )
}

/** Soft background image for Velvet / Mementos / celebrations. No children needed. */
export function P5ArtBackdrop({
  src,
  className = 'p5-art-backdrop',
  opacity = 0.22,
}: {
  src: string | null | undefined
  className?: string
  opacity?: number
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) return null
  const style = { '--p5-backdrop-opacity': String(opacity) } as CSSProperties
  return (
    <img
      className={className}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={style}
      onError={() => setFailedSrc(src)}
    />
  )
}
