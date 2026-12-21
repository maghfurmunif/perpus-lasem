import { createClient } from '@supabase/supabase-js'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

const url = process.env.VITE_SUPABASE_URL?.trim()
const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
const email = 'admin@perpuslasem.id'
const name = 'ADMIN PERPUS'

async function main() {
  if (!url) throw Error('VITE_SUPABASE_URL masih kosong di .env.local.')
  if (!key) throw Error('Isi SUPABASE_SECRET_KEY di .env.local dengan Secret key lengkap dari Supabase.')
  if (key.includes('•') || key.includes('...')) throw Error('Kunci tersamarkan. Salin nilai lengkap dari dashboard Supabase.')
  if (key === process.env.VITE_SUPABASE_ANON_KEY?.trim() || key.startsWith('sb_publishable_')) {
    throw Error('Pembuatan admin memerlukan kunci server Supabase. Kunci publik tidak dapat digunakan.')
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) throw Error('Gunakan URL proyek Supabase resmi.')
  if (!process.stdin.isTTY) throw Error('Gunakan terminal interaktif.')
  const client = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
  console.log('Buat admin',email,'di',url)
  const terminal = createInterface({input:process.stdin, output:new Writable({write(_chunk,_enc,done){done()}}), terminal:true, historySize:0})
  let password
  try {
    console.log('Ketik kata sandi baru (12-128 karakter, tersembunyi), lalu Enter.')
    password = await terminal.question('')
    if (password.length < 12 || password.length > 128) throw Error('Panjang kata sandi tidak sesuai.')
    console.log('Ulangi kata sandi, lalu Enter.')
    if (password !== await terminal.question('')) throw Error('Konfirmasi tidak sama.')
  } finally { terminal.close() }
  const {data,error} = await client.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{nama_lengkap:name}})
  if (error || !data.user) throw Error(error?.message || 'Akun gagal dibuat.')
  const id = data.user.id
  const update = await client.from('profiles').update({role:'admin',aktif:true}).eq('id',id).select('id,role,aktif').single()
  if (update.error || update.data?.role !== 'admin' || !update.data.aktif) {
    const rollback = await client.auth.admin.deleteUser(id)
    throw Error(rollback.error ? 'Periksa akun baru di Supabase. Profil gagal dan pembatalan gagal.' : 'Profil admin gagal. Pembuatan akun dibatalkan.')
  }
  console.log('Akun admin aktif:',email)
}
main().catch(error => { console.error(error.message); process.exitCode = 1 })
