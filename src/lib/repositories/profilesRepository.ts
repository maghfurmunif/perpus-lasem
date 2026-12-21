import type { Profile } from '../../types'
import type { ProfileRow } from '../database.types'
import { toDbError } from '../dbErrors'
import { hasSupabase, supabase } from '../supabase'

export async function fetchProfiles(adminOnly = false): Promise<Profile[]> {
  if (!hasSupabase) return []
  let query = supabase.from('profiles').select('*')
  if (adminOnly) query = query.in('role',['admin','superadmin','pustakawan','kepala_desa'])
  const { data, error } = await query.order('created_at', { ascending: false })
  if (error || !data) throw toDbError(error, 'Profil gagal dimuat.')
  return (data as unknown as ProfileRow[]).map((row) => ({
    id: row.id,
    nama_lengkap: row.nama_lengkap,
    email: row.email,
    nomor_wa: row.nomor_wa,
    alamat: row.alamat,
    role: row.role as Profile['role'],
    aktif: row.aktif,
    created_at: row.created_at,
  }))
}

