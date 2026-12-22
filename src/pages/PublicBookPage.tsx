import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Download, Lock, Star } from 'lucide-react';
import type { Book } from '../types';
import * as db from '../lib/db';

import { useAuth } from '../features/auth/AuthContext';
import { usernameFor } from '../routes/paths';
export default function PublicBookPage() {
  const { bookSlug } = useParams(); const location = useLocation();
  const [book, setBook] = useState<Book | undefined>((location.state as { book?: Book } | null)?.book);
  const {user}=useAuth();
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    async function load(){
      if(!bookSlug)return; setError('');
      const uuid=/^[a-f0-9-]{36}$/i.test(bookSlug);
      const data=uuid?(await db.fetchBooksPaginated(0,1,true,undefined,'',bookSlug)).data:(await db.fetchPublishedBooks()).data;
      const found=uuid?data[0]:data.find(b=>b.title.toLowerCase().replace(/[^a-z0-9]+/g,'-')===bookSlug);
      if(active){setBook(found);setError(found?'':'Buku tidak ditemukan atau belum diterbitkan.')}
    }
    void load().catch(()=>{if(active)setError('Koleksi tidak dapat diakses.')});
    return ()=>{active=false};
  },[bookSlug]);
  if(error) return <main className="p-8">{error} <Link to="/koleksi">Kembali ke katalog</Link></main>;
  if(!book)return <p className="p-8">Memuat buku...</p>;
  return <main className="min-h-screen bg-[#F8F9FA] px-5 py-10 text-[#1F2937]"><div className="mx-auto max-w-5xl"><Link to="/koleksi" className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E4D3E]"><ArrowLeft className="h-4 w-4"/> Kembali ke koleksi</Link><article className="mt-6 grid gap-8 rounded-3xl bg-white p-6 shadow-sm md:grid-cols-[260px_1fr] md:p-10"><img src={book.coverImage || '/logo-terang-literasi-transparent.png'} onError={(e) => { e.currentTarget.src = '/logo-terang-literasi-transparent.png'; }} className="h-[360px] w-full rounded-2xl object-cover bg-[#F4EFEA]" alt={book.title}/><div><span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-800">{book.category}</span><h1 className="mt-4 text-3xl font-bold text-[#1B4332]">{book.title}</h1><p className="mt-2 text-slate-500">Oleh {book.author} · {book.year}</p><p className="mt-5 leading-relaxed text-slate-600">{book.description}</p><div className="mt-6 flex flex-wrap gap-3 text-sm text-slate-600"><span className="flex items-center gap-1"><Star className="h-4 w-4 fill-[#D97706] text-[#D97706]"/> {book.rating.toFixed(1)}</span><span>{book.pages} halaman</span><span>{book.medium==='both'?'Fisik dan '+book.format:book.format} · {book.fileSize}</span></div><div className="mt-8 flex flex-wrap gap-3"><Link className="primary-action" to={user?'/app/'+usernameFor(user)+'/koleksi/'+book.id:'/login?book='+book.id}><BookOpen size={18}/>{user?'Buka koleksi anggota':book.medium==='physical'?'Masuk untuk reservasi':'Masuk untuk baca dan unduh'}</Link></div></div></article></div></main>
}
