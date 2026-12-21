import { useEffect, useState } from 'react'
import type { Book } from '../types'

interface Entry { owner: string; book: Book; file?: Blob; savedAt: number }

async function shelf<T>(owner: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  if (!owner) throw new Error('Masuk terlebih dahulu.')
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('perpus-lasem-v2', 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('books', {keyPath: ['owner', 'book.id']})
      store.createIndex('owner', 'owner')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('books', mode)
      const request = action(tx.objectStore('books'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error ?? new Error('Penyimpanan perangkat gagal.'))
    })
  } finally { db.close() }
}

export async function listDownloads(owner: string): Promise<Entry[]> {
  const items: Entry[] = await shelf(owner, 'readonly', store => store.index('owner').getAll(owner))
  return items.sort((a,b) => b.savedAt - a.savedAt)
}

export async function saveDownloadedBook(owner: string, book: Book, file?: Blob) {
  if (book.fileUrl && !file?.size) throw new Error('File kosong.')
  await shelf(owner, 'readwrite', store => store.put({owner, book, file, savedAt: Date.now()}))
}

export async function removeDownloadedBook(owner: string, id: string) {
  await shelf(owner, 'readwrite', store => store.delete([owner,id]))
}

export async function getCachedBookFile(owner: string, id: string) {
  const entry: Entry | undefined = await shelf(owner, 'readonly', store => store.get([owner,id]))
  return entry?.file ? URL.createObjectURL(entry.file) : null
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )

  useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  return online
}
