import { collectCatalog } from '../catalogPages'
import type { Book, BookReview } from '../../types'
import { hasSupabase, supabase } from '../supabase'
import type { BookRow, RatingSummaryRow } from '../database.types'
import { DbError, toDbError } from '../dbErrors'

const DEFAULT_PAGE_SIZE = 24

function mapBook(row: BookRow, rating: RatingSummaryRow | undefined): Book {
  return {
    id: row.id, medium: row.medium ?? (row.format==='Buku Fisik'?'physical':'digital'), updatedAt:row.updated_at, deletedAt:row.deleted_at,
    title: row.title,
    author: row.author,
    category: row.category as Book['category'],
    coverImage: row.cover_image ?? '',
    fileUrl: row.file_url ?? undefined,
    format: row.format as Book['format'],
    accessType: row.access_type as Book['accessType'],
    pages: row.pages,
    fileSize: row.file_size ?? '-',
    rating: rating?.rating ?? 0,
    ratingCount: rating?.rating_count ?? 0,
    totalCopies: row.total_copies,
    availableCopies: row.available_copies,
    description: row.description,
    isbn: row.isbn ?? undefined,
    year: row.year,
    publisher: row.publisher ?? '-',
    tags: row.tags ?? [],
    isFeatured: row.is_featured,
    isPopular: row.is_popular,
    isNew: row.is_new,
    isPublished: row.is_published,
    publishedAt: row.published_at ?? undefined,
    sampleChapters: row.sample_chapters ?? [],
    reviews: [] as BookReview[],
  }
}

async function fetchRatingSummaries(bookIds: string[]): Promise<Map<string, RatingSummaryRow>> {
  if (!bookIds.length) return new Map()
  const { data, error } = await supabase.from('book_rating_summary').select('*').in('book_id', bookIds)
  if (error) throw toDbError(error, 'Rating buku gagal dimuat.')
  return new Map((data as RatingSummaryRow[]).map((row) => [row.book_id, row]))
}

export async function fetchBooksPage(page = 0, pageSize = DEFAULT_PAGE_SIZE, publishedOnly = false, category?: string, term = '', id?: string) {
  if (!hasSupabase) throw new DbError('Koneksi Supabase belum dikonfigurasi.', 'configuration')
  const from = page * pageSize
  const to = from + pageSize - 1
  let query = supabase.from(publishedOnly?'catalog_public':'books').select('*', { count: 'exact' }).order('created_at', { ascending: false }).order('id').range(from, to)
  if (id) query=query.eq('id',id)
  if (!publishedOnly) query=query.is('deleted_at',null)
  if (publishedOnly && term.trim()) query=query.ilike('search_text','%'+term.trim().replace(/[%_]/g,' ')+'%')
  if (category && category !== 'Semua') query = query.eq('category',category)
  if (publishedOnly) query = query.eq('is_published', true)
  const { data, error, count } = await query
  if (error || !data) throw toDbError(error, 'Gagal memuat buku.')
  const rows = data as unknown as BookRow[]
  const ratings = new Map<string, RatingSummaryRow>()
  for (let start = 0; start < rows.length; start += 100) {
    const batch = await fetchRatingSummaries(rows.slice(start, start + 100).map(row => row.id)).catch(()=>new Map<string,RatingSummaryRow>())
    batch.forEach((rating, id) => ratings.set(id, rating))
  }
  return {
    data: rows.map((row) => mapBook(row, ratings.get(row.id))),
    hasMore: count !== null && from + rows.length < count,
    total: count ?? rows.length,
  }
}

export const fetchBooks = () => collectCatalog((page,size) => fetchBooksPage(page,size))
export const fetchPublishedBooks = () => collectCatalog((page,size) => fetchBooksPage(page,size,true))
