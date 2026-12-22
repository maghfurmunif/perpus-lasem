import { useEffect, useState } from 'react'
import { categories, categoryName } from './bookSave'
import { hasSupabase, supabase } from './supabase'

async function readCategories() {
  const {data,error} = await supabase.from('book_categories').select('name').order('name')
  if (error) throw error
  return data.map(row => String(row.name))
}

export function useCategories(enabled = true) {
  const [names,setNames] = useState<string[]>([...categories])
  const [warning,setWarning] = useState('')
  useEffect(() => {
    if (!enabled || !hasSupabase) return
    let active = true
    readCategories().then(rows => {
      if (active) setNames(old => [...new Set([...old,...rows])])
    }).catch(() => {
      if (active) setWarning('Daftar kategori tambahan belum tersedia. Periksa koneksi dan migrasi kategori Supabase.')
    })
    return () => { active = false }
  }, [enabled])

  async function addCategory(raw: string) {
    const name = categoryName(raw)
    const existing = names.find(item => item.toLowerCase() === name.toLowerCase())
    if (existing) return existing
    if (!hasSupabase) throw new Error('Hubungkan Supabase untuk membuat kategori.')
    const {error} = await supabase.from('book_categories').insert({name})
    if (error?.code === '23505') {
      const rows = await readCategories()
      setNames(rows)
      const found = rows.find(item => item.toLowerCase() === name.toLowerCase())
      if (found) return found
    }
    if (error) throw new Error(error.code === '42501' ? 'Hanya admin aktif yang dapat menambah kategori.' :
      'Kategori gagal disimpan. Periksa koneksi dan migrasi kategori Supabase (' + error.code + ').')
    setNames(old => [...new Set([...old,name])])
    setWarning('')
    return name
  }
  return {names,addCategory,warning}
}
