import { hasSupabase, supabase } from './supabase'
import type { HomeStats } from './homeStats'

export function recordClick(id: string, action: 'read' | 'download') {
  if (!hasSupabase || !id) return
  // Never delay navigation or file opening for analytics.
  void Promise.resolve(supabase.rpc('record_catalog_click', {p_book_id:id,p_action:action}))
    .catch(() => undefined)
}

export async function fetchHomeStats(): Promise<HomeStats | null> {
  if (!hasSupabase) return null
  const {data,error} = await supabase.rpc('home_catalog_stats')
  if (!error && data) return data as HomeStats
  // Keep public counts available while the database migration is pending.
  const [books,categories] = await Promise.all([
    supabase.from('books').select('id',{head:true,count:'exact'}).eq('is_published',true),
    supabase.from('book_categories').select('name',{head:true,count:'exact'})
  ])
  return { titles:books.count, categories:categories.count, members:null, borrows:null,
    reads:null, downloads:null, topics:[] }
}
