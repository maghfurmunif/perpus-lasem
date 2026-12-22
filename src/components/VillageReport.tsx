import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'

type Rows=Record<string,(Record<string,number|string>)[]|null>
const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})
export function VillageReport(){
 const [year,setYear]=useState(Number(date.slice(0,4)))
 const [month,setMonth]=useState(Number(date.slice(5,7)))
 const [report,setReport]=useState<Rows>({})
 const [error,setError]=useState('')
 const [head,setHead]=useState('')
 const [manager,setManager]=useState('')
 const label=month?new Date(year,month-1,1).toLocaleString('id-ID',{month:'long',year:'numeric'}):String(year)
 useEffect(()=>{
   let active=true;setReport({});setError('')
   if(year<1900||year>9998)return
   const day=(n:number)=>new Date(Date.UTC(year,n,1)).toISOString().slice(0,10)
   void supabase.rpc('library_report',{p_start:day(month?month-1:0),p_end:day(month||12)}).then(({data,error})=>{
    if(!active)return
    if(error)setError(error.message);else setReport(data)
   })
   return ()=>{active=false}
 },[year,month])
 const days=report.Harian??[]
 const total=(key:string)=>days.reduce((sum,x)=>sum+Number(x[key]),0)
 const groups=Object.entries(report).map(([name,rows])=>[name,rows??[]] as const)
 async function excel(){
  try{
   const {Workbook}=await import('exceljs')
   const workbook=new Workbook()
   for(const [name,rows] of groups){
     const sheet=workbook.addWorksheet(name)
     sheet.addRow(['Terang Literasi | Desa Lasem, Sidayu, Gresik',label])
     const columns=Object.keys(rows[0]??{})
     const header=sheet.addRow(columns)
     header.font={bold:true,color:{argb:'FFFFFFFF'}}
     header.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF185743'}}
     rows.forEach(r=>sheet.addRow(columns.map(key=>r[key])))
     sheet.columns.forEach(col=>col.width=30)
     sheet.addRow([]);sheet.addRow(['Kepala Desa',head]);sheet.addRow(['Kepala Perpustakaan',manager])
   }
   const url=URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()]))
   const a=document.createElement('a');a.href=url;a.download='Laporan-Lasem-'+label+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
  }catch{setError('Ekspor gagal. Periksa koneksi.')}
 }
 const peak=Math.max(1,...days.map(d=>Number(d.kunjungan)))
 return <div className="panel3 report3 space-y-6">
 <div className="no-print flex flex-wrap items-end gap-3">
 <label>Periode<select value={month} onChange={e=>setMonth(Number(e.target.value))}>{Array.from({length:13},(_,i)=><option key={i} value={i}>{i?new Date(2026,i-1,1).toLocaleString('id-ID',{month:'long'}):'Tahunan'}</option>)}</select></label>
 <label>Tahun<input type="number" value={year} min={1900} max={9998} onChange={e=>setYear(Number(e.target.value))}/></label>
 <label>Kepala desa<input value={head} onChange={e=>setHead(e.target.value)}/></label>
 <label>Kepala perpustakaan<input value={manager} onChange={e=>setManager(e.target.value)}/></label>
 <button disabled={!groups.length} onClick={()=>void excel()}>Excel</button>
 <button disabled={!groups.length} onClick={()=>window.print()}>Cetak / PDF</button></div>
 {error&&<p role="alert">{error}</p>}
 <header className="border-b-2 border-emerald-900 py-4 text-center"><p>PEMERINTAH DESA LASEM • KECAMATAN SIDAYU • KABUPATEN GRESIK</p><h2>Perpustakaan Terang Literasi</h2><strong>Laporan layanan • {label}</strong></header>
 <p>Koleksi dan akun menunjukkan kondisi saat laporan dibuat. Aktivitas dihitung sejak pencatatan diaktifkan. Kunjungan dihitung per sesi tab beranda.</p>
 {days.length>0&&<><strong>{total('kunjungan')} kunjungan · {total('baca')} klik baca · {total('unduh')} klik unduh</strong>
 <div aria-label="Grafik kunjungan harian" className="flex items-end h-28 gap-px">{days.map(row=><div key={row.tanggal} className="bg-emerald-700 flex-1 rounded-t" title={row.tanggal+' · '+row.kunjungan} style={{height:(Number(row.kunjungan)/peak)*100+'%'}}/>)}</div></>}
 {groups.map(([name,rows])=><section className="overflow-x-auto" key={name}><h2>{name}</h2>
 {!rows.length?<p>Belum ada data.</p>:<table><thead><tr>{Object.keys(rows[0]).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{Object.values(r).map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>}</section>)}
 <footer className="flex justify-around text-center">{['Kepala Desa Lasem','Kepala Perpustakaan'].map((s,i)=><div key={s}>{s}<p className="mt-16 underline">{(i?manager:head)||'....................................'}</p></div>)}</footer></div>
}
