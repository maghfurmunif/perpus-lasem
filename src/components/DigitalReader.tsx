import {useEffect,useRef,useState} from 'react'
import type {PDFDocumentProxy} from 'pdfjs-dist'
import type {Rendition} from 'epubjs'
import type {Book} from '../types'
import {supabase} from '../lib/supabase'
import {previewLinks} from '../lib/previewLinks'
import {DrivePreview} from './DrivePreview'

import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

type Props={book:Book;owner:string;url:string;onClose:()=>void;onDownload:(b:Book)=>void}
type Position={chapter:number;progress:number;notes:string;marks:number[];cfi:string;updated_at:string}
const blank:Position={chapter:1,progress:0,notes:'',marks:[],cfi:'',updated_at:''}
export default function DigitalReader({book,owner,url,onClose,onDownload}:Props){
 const key='lasem-read:'+owner+':'+book.id
 const [pos,setPos]=useState<Position|null>(null)
 const [dark,setDark]=useState(false),[tools,setTools]=useState(false)
 const [scale,setScale]=useState(1),[failed,setFailed]=useState(false)
 const [pdf,setPdf]=useState<PDFDocumentProxy|null>(null)
 const [status,setStatus]=useState('')
 const canvas=useRef<HTMLCanvasElement>(null),host=useRef<HTMLDivElement>(null)
 const epub=useRef<Rendition|null>(null)
 const start=useRef<Position>(blank)
 const links=previewLinks(book)
 const isPdf=book.format==='PDF'
 const page=pos?.chapter??1
 useEffect(()=>{
   let live=true
   async function init(){
     let saved=blank
     try{saved=JSON.parse(localStorage.getItem(key)||'null')||blank}catch{}
     if(navigator.onLine){
       const {data}=await supabase.from('reading_progress').select('chapter,progress,notes,marks,cfi,updated_at').eq('user_id',owner).eq('book_id',book.id).maybeSingle()
       if(data&&(!saved.updated_at||Date.parse(data.updated_at)>Date.parse(saved.updated_at)))saved=data
     }
     if(live){start.current={...blank,...saved,chapter:Math.max(1,saved.chapter)};setPos({...start.current,updated_at:new Date().toISOString()})}
   }
   void init()
   return ()=>{live=false}
 },[key])
 useEffect(()=>{
   if(!pos)return
   const value={...pos,updated_at:new Date().toISOString()}
   try{localStorage.setItem(key,JSON.stringify(value));setStatus('Tersimpan di perangkat')}catch{setStatus('Memori perangkat penuh')}
   if(!navigator.onLine)return
   const timer=setTimeout(()=>{
     void supabase.from('reading_progress').upsert({...value,user_id:owner,book_id:book.id},{onConflict:'user_id,book_id'}).then(({error})=>{if(!error)setStatus('Tersinkron')})
   },500)
   return ()=>clearTimeout(timer)
 },[pos])
 useEffect(()=>{
   if(!pos||failed)return
   let live=true,dispose=()=>{}
   const abort=new AbortController()
   async function open(){
     if(links?.viewer==='drive'&&!url.startsWith('blob:')){setFailed(true);return}
     const response=await fetch(url,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(20000)]),referrerPolicy:'no-referrer'})
     if(!response.ok)throw Error()
     const data=await response.arrayBuffer()
     if(isPdf){
       const lib=await import('pdfjs-dist')
       if(!live)return
       lib.GlobalWorkerOptions.workerSrc=worker
       const task=lib.getDocument({data})
       dispose=()=>{void task.destroy()}
       const doc=await task.promise
       if(live)setPdf(doc)
     }else{
       const lib=await import('epubjs')
       if(!live||!host.current)return
       const doc=lib.default(data)
       dispose=()=>doc.destroy()
       const view=doc.renderTo(host.current,{width:'100%',height:'100%',spread:'none',allowScriptedContent:false})
       epub.current=view
       view.on('relocated',(loc:any)=>{
         if(live)setPos(p=>p&&({...p,cfi:loc.start.cfi,chapter:loc.start.index+1,progress:Math.round(100*(loc.start.index+1)/Math.max(1,(doc.spine as any).length))}))
       })
       await view.display(start.current.cfi||undefined)
     }
   }
   void open().catch(()=>{if(live)setFailed(true)})
   return ()=>{live=false;abort.abort();dispose();epub.current=null}
 },[url,!!pos,failed])
 useEffect(()=>{
   if(!pdf||!canvas.current)return
   const el=canvas.current
   let live=true,stop=()=>{}
   void pdf.getPage(Math.min(page,pdf.numPages)).then(p=>{
     if(!live)return
     const factor=Math.min(2,window.devicePixelRatio)
     const width=Math.min(1050,el.parentElement!.clientWidth)*scale
     const viewport=p.getViewport({scale:width*factor/p.getViewport({scale:1}).width})
     el.width=viewport.width;el.height=viewport.height;el.style.width=width+'px'
     el.parentElement!.scrollTop=0
     const task=p.render({canvas:el,viewport})
     stop=()=>task.cancel()
     return task.promise
   }).catch(()=>{if(live)setFailed(true)})
   return ()=>{live=false;stop()}
 },[pdf,page,scale])
 function jump(n:number){
   if(pdf){const chapter=Math.max(1,Math.min(n,pdf.numPages)); setPos(p=>p&&({...p,chapter,progress:Math.round(100*chapter/pdf.numPages)}))}
   else void epub.current?.display(n-1)
 }
 if(failed&&links)return <DrivePreview bookId={book.id} title={book.title} links={links} onClose={onClose}/>
 if(failed)return <div className="fixed inset-0 z-[100] bg-white p-8">Buku tidak dapat dibuka. Periksa izin file atau unduh EPUB terlebih dahulu. <button onClick={onClose}>Kembali</button></div>
 return <div className="reader3 fixed inset-0 z-[100] flex flex-col bg-stone-100">
 <header className="flex flex-wrap items-center gap-2 bg-emerald-950 p-2 text-white"><button onClick={onClose}>Kembali</button><strong className="flex-1 truncate">{book.title}</strong>
 <button onClick={()=>setDark(!dark)}>{dark?'Terang':'Malam'}</button><button onClick={()=>setTools(!tools)}>Catatan</button>
 <button onClick={()=>void document.documentElement.requestFullscreen?.().catch(()=>{})}>Layar penuh</button>
 <button onClick={()=>onDownload(book)}>Unduh</button></header>
 {tools&&pos&&<aside className="p-3 bg-emerald-50"><textarea className="w-full p-2" maxLength={8000} placeholder="Catatan pribadi" value={pos.notes} onChange={e=>setPos({...pos,notes:e.target.value})}/><small>{status}</small>
 <button onClick={()=>setPos({...pos,marks:pos.marks.includes(page)?pos.marks.filter(n=>n!==page):[...pos.marks,page]})}>{pos.marks.includes(page)?'Hapus penanda':'Tandai posisi'}</button>
 {pos.marks.map(n=><button key={n} onClick={()=>jump(n)}>{n}</button>)}</aside>}
 <div className="min-h-0 flex-1 overflow-auto bg-white" style={{filter:dark?'invert(1) hue-rotate(180deg)':'none'}}>
 {isPdf?<><canvas className="mx-auto max-w-none" ref={canvas}/>{!pdf&&<p className="text-center">Membuka PDF...</p>}</>:<div ref={host} className="h-full"/>}</div>
 <footer className="flex flex-wrap justify-center items-center gap-2 bg-white p-2">
 <button onClick={()=>isPdf?jump(page-1):void epub.current?.prev()}>Sebelumnya</button>
 <span>{isPdf?'Halaman':'Bab'} {page}{pdf?' / '+pdf.numPages:''}</span>
 <button onClick={()=>isPdf?jump(page+1):void epub.current?.next()}>Berikutnya</button>
 {[0.8,1,1.4].map(n=><button key={n} onClick={()=>{setScale(n);epub.current?.themes.fontSize(n*100+'%')}}>{n*100}%</button>)}</footer></div>
}
