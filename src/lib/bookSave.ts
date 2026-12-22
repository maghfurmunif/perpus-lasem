import type { BookCategory } from '../types'

export const categories: readonly BookCategory[] = [
  'Edukasi', 'Pertanian', 'UMKM', 'Budaya Desa', 'Fiksi & Populer'
]

export function categoryName(input: string) {
  const name = input.trim().replace(/\s+/g, ' ')
  if (!name || name.toLowerCase() === 'semua' || [...name].length > 80 || /[\x00-\x1f\x7f]/.test(name))
    throw new Error('Gunakan nama kategori 1–80 karakter selain “Semua”.')
  return name
}

export function bookDetails(category: BookCategory, labels: string, options: readonly string[] = categories) {
  if (!options.includes(category)) throw new Error('Pilih kategori utama dari daftar.')
  const tags = [...new Set(labels.split(',').map(s => s.trim()).filter(Boolean))]
  return { category, tags }
}

export function bookSaveError({code, message}: {code: string; message: string}) {
  if (code === 'P0001' && message.includes('pinjaman aktif')) return new Error(message)
  if (code === '23505' && /isbn/i.test(message))
    return new Error('ISBN sudah digunakan. Cari buku di katalog lalu edit data yang ada.')
  if (code === '23505') return new Error('Data buku sudah terdaftar. Periksa katalog.')
  if (['23514','23503'].includes(code) && /category/i.test(message))
    return new Error('Kategori belum tersedia. Periksa daftar kategori dan migrasi Supabase.')
  if (code === '23514' && /stock|copies/i.test(message))
    return new Error('Periksa stok. Salinan tersedia harus antara nol dan total salinan.')
  if (code === '42501') return new Error('Akses simpan ditolak. Periksa peran admin dan status akun.')
  if (code === 'PGRST204' || code === '42703')
    return new Error('Kolom katalog belum sesuai. Minta pengelola memeriksa migrasi Supabase (' + code + ').')
  if (/fetch|network/i.test(message)) return new Error('Koneksi terputus. Periksa katalog sebelum mencoba lagi.')
  return new Error('Buku gagal disimpan. Laporkan kode ' + (code || 'tanpa kode') + ' kepada pengelola.')
}
