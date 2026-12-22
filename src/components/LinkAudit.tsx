import {useState} from 'react'
import {Link} from 'react-router-dom'
import type {Book} from '../types'
import {driveLinks} from '../lib/driveLinks'

async function inspect(book:Book){
 if(!book.fileUrl)return book.sampleChapters.length?'Teks tersedia':'Tautan kosong'
 let url:URL
 try {url=new URL(book.fileUrl)} catch {return 'URL tidak valid'}
 if(url.protocol!=='https:'||url.username||url.password)return 'Periksa URL HTTPS'
 if(driveLinks(book.fileUrl))return 'Periksa izin Drive secara manual'
 // Restrict automatic network checks to known public hosting services.
 if(!['res.cloudinary.com','kelasoffice.id','archive.org'].includes(url.hostname))return 'Periksa manual'
 try{
   const response=await fetch(url,{method:'HEAD',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)})
   if([404,410].includes(response.status))return 'File tidak ditemukan'
   if(!response.ok)return 'Periksa manual ('+response.status+')'
   if(response.headers.get('content-type')?.includes('text/html'))return 'Halaman web, periksa file'
   return 'Dapat dijangkau'
 }catch{return 'Periksa manual (izin jaringan)'}
}
export function LinkAudit({books,base}:{books:Book[];base:string}){
 const [results,setResults]=useState<Record<string,string>>({})
 const [busy,setBusy]=useState(false)
 const digital=books.filter(b=>b.medium!=='physical')
 async function run(){
   setBusy(true);setResults({})
   try{
     for(let i=0;i<digital.length;i+=4){
       await Promise.all(digital.slice(i,i+4).map(async b=>{
         const result=await inspect(b)
         setResults(old=>({...old,[b.id]:result}))
       }))
     }
   }finally{setBusy(false)}
 }
 return <details className="panel3"><summary className="cursor-pointer font-bold">Kesehatan tautan • {digital.length} judul digital</summary>
 <p>Periksa tautan kosong, format URL, serta respons host yang didukung. Pembatasan browser atau izin Drive memerlukan pemeriksaan manual.</p>
 <button disabled={busy} onClick={()=>void run()}>{busy?'Memeriksa…':'Periksa katalog'}</button> {Object.keys(results).length} diperiksa
 <div className="max-h-80 overflow-auto">{digital.filter(b=>results[b.id]&&!['Dapat dijangkau','Teks tersedia'].includes(results[b.id])).map(b=><div key={b.id} className="record3"><div>{b.title}<p>{results[b.id]}</p></div><Link to={base+'/katalog-buku/edit/'+b.id}>Periksa</Link></div>)}</div></details>
}
