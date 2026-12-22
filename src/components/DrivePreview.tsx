import { useEffect, useRef } from 'react'
import { ArrowLeft, Download, ExternalLink } from 'lucide-react'
import type { driveLinks } from '../lib/driveLinks'

type Props = {
  title: string
  links: NonNullable<ReturnType<typeof driveLinks>>
  onClose: () => void
}

export function DrivePreview({ title, links, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return <dialog ref={dialog} aria-label={title} onCancel={onClose}
    className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-slate-900 p-0 text-white">
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 bg-[#1E4D3E] px-4 py-2">
        <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-1">
          <ArrowLeft size={18}/> Kembali
        </button>
        <strong className="order-last w-full truncate pb-1 sm:order-none sm:w-auto sm:flex-1">{title}</strong>
        <a href={links.download} target="_blank" rel="noopener noreferrer"
          className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 font-semibold text-emerald-900">
          <Download size={17}/> Unduh
        </a>
      </header>
      <iframe title={'Pratinjau ' + title} src={links.preview} allowFullScreen className="min-h-0 w-full flex-1 border-0" />
      <a className="flex min-h-11 items-center justify-center gap-2 p-2 text-sm" href={links.view}
        target="_blank" rel="noopener noreferrer">Pratinjau bermasalah? Buka di Google Drive <ExternalLink size={15}/></a>
    </div>
  </dialog>
}
