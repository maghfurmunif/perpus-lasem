import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import {useAuth} from '../features/auth/AuthContext'

type Row=Record<string,any>
export function Operations({section,refresh}:{section:string;refresh?:()=>void}) {
 const {role,user}=useAuth()
 const [items,setItems]=useState<Row[]>([])
 const [filter,setFilter]=useState('')
 const [issue,setIssue]=useState('')
 const [busy,setBusy]=useState(false)
 const member=section==='reservasi'
 const queue=member||section==='sirkulasi'
 const accounts=section==='anggota'||section==='pengaturan-admin'
 async function load(){
   setIssue('')
   let q=queue?supabase.from('reservations').select('id,member_id,created_at,status,books(title),profiles(nama_lengkap)').eq('status','pending').order('created_at').order('id'):
    accounts?supabase.from('profiles').select('id,nama_lengkap,email,aktif,role,created_at').order('nama_lengkap'):
    section==='riwayat'?supabase.from('staff_log').select('*').order('created_at',{ascending:false}).limit(200):
    supabase.from('books').select('id,title,deleted_at').not('deleted_at','is',null).order('deleted_at',{ascending:false})
   if(member)q=q.eq('member_id',user!.id)
   if(accounts) q=section==='anggota'?q.eq('role','anggota'):q.neq('role','anggota')
   const {data,error}=await q
   if(error){setIssue('Daftar gagal dimuat. Periksa migrasi dan akses akun.');return}
   if(section==='riwayat'){
     const {data:people}=await supabase.from('profiles').select('id,nama_lengkap').neq('role','anggota')
     setItems((data as Row[]).map(r=>({...r,actor:people?.find(p=>p.id===r.actor)?.nama_lengkap??'Sistem'})))
   }else setItems(data as Row[])
 }
 useEffect(()=>{void load()},[section,user?.id])
 async function act(row:Row,choice:string){
   if(busy)return
   const label=({approved:'Serahkan buku dan mulai pinjaman 14 hari',cancelled:'Batalkan reservasi',rejected:'Tolak permintaan'} as Record<string,string>)[choice]??choice
   if(!window.confirm(label+'?'))return
   setBusy(true)
   try{
     const {error}=queue?await supabase.rpc('decide_reservation',{p_id:row.id,p_choice:choice}):
       accounts?await supabase.rpc('set_account_active',{p_id:row.id,p_active:!row.aktif}):
       await supabase.from('books').update({deleted_at:null,is_published:true}).eq('id',row.id)
     if(error)throw error
     await load();refresh?.()
   }catch(e){setIssue((e as Error).message)}finally{setBusy(false)}
 }
 const rows=items.filter(r=>JSON.stringify(r).toLowerCase().includes(filter.toLowerCase()))
 return <section className="panel3 space-y-3">
 <h2>{queue?'Antrean reservasi fisik':accounts?'Status akun':section==='riwayat'?'200 aktivitas terbaru':'Sampah buku'}</h2>
 {queue&&<p>{member?'Tunggu konfirmasi petugas saat mengambil buku.':'Setujui saat menyerahkan buku. Antrean diurutkan dari permintaan terlama.'}</p>}
 {section==='sampah'&&<p>Pemulihan menerbitkan kembali buku. Simpan minimal 30 hari sebelum meninjau penghapusan.</p>}
 {issue&&<p role="alert">{issue}</p>}
 {items.length>5&&<input placeholder="Cari dalam daftar" value={filter} onChange={e=>setFilter(e.target.value)}/>}
 {!rows.length&&!issue&&<p>Belum ada data.</p>}
 {rows.map(r=><div className="record3" key={r.id}><div><strong>{r.books?.title??r.nama_lengkap??r.subject??r.title}</strong>
 <p>{queue?r.profiles?.nama_lengkap:accounts?[r.email,r.role,r.aktif?'Aktif':'Nonaktif'].join(' · '):[r.actor,r.action].filter(Boolean).join(' · ')} {new Date(r.deleted_at??r.created_at).toLocaleDateString('id-ID')}</p></div>
 {queue?(member?<button disabled={busy} onClick={()=>act(r,'cancelled')}>Batalkan</button>:<><button disabled={busy} onClick={()=>act(r,'approved')}>Serahkan</button><button disabled={busy} onClick={()=>act(r,'rejected')}>Tolak</button></>):accounts?(r.role!=='superadmin'&&r.id!==user?.id&&(role==='superadmin'||r.role==='anggota')&&<button disabled={busy} onClick={()=>act(r,r.aktif?'Nonaktifkan':'Aktifkan')}>{r.aktif?'Nonaktifkan':'Aktifkan'}</button>):section==='sampah'?<button disabled={busy} onClick={()=>act(r,'Pulihkan')}>Pulihkan</button>:null}
 </div>)}</section>
}
