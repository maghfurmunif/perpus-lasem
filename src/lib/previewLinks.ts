import type { Book } from '../types'
import { driveLinks } from './driveLinks'

export function previewLinks(book?: Pick<Book, 'fileUrl' | 'format' | 'accessType'>) {
  if (!book?.fileUrl) return null
  const drive = driveLinks(book.fileUrl)
  if (drive) return { ...drive, source: 'Google Drive', viewer: 'drive' as const }
  if (book.format !== 'PDF') return null
  let url: URL
  try { url = new URL(book.fileUrl) } catch { return null }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
  const original = url.href
  // Only send plain, open-access PDF links to an external viewer.
  const useGoogle = book.accessType === 'Akses Terbuka' && !url.search && !url.hash &&
    /\.pdf$/i.test(url.pathname) && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) &&
    !/\.(local|internal|localhost)$/i.test(url.hostname)
  return {
    preview: useGoogle ? 'https://docs.google.com/gview?embedded=1&url=' + encodeURIComponent(original) : original,
    view: original,
    download: original,
    source: 'situs asal',
    viewer: useGoogle ? 'google' as const : 'native' as const,
  }
}
