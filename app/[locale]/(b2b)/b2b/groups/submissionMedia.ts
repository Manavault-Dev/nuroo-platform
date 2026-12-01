export function getMediaTypeFromUrl(url: string): 'image' | 'video' {
  try {
    const pathSegment = new URL(url).pathname.split('/o/')[1] || ''
    const ext = decodeURIComponent(pathSegment).split('.').pop()?.toLowerCase().split('?')[0] || ''
    if (['mp4', 'mov', 'avi', 'webm', 'm4v', '3gp'].includes(ext)) return 'video'
  } catch {
    /* ignore */
  }
  return 'image'
}

export function proxyUrl(url: string): string {
  return `/api/media?url=${encodeURIComponent(url)}`
}
