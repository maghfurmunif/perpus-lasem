import assert from 'node:assert/strict'
import test from 'node:test'
import { previewLinks } from '../src/lib/previewLinks'

const fileUrl = 'https://kelasoffice.id/wp-content/uploads/2024/11/Ebook-Belajar-Tuntas-Rumus-Fungsi-Microsoft-Excel.pdf'
const book = {fileUrl, format:'PDF', accessType:'Akses Terbuka'} as const

test('KelasOffice opens in preview, download points to original PDF', () => {
  const links = previewLinks(book)!
  const preview = new URL(links.preview)
  assert.equal(preview.hostname, 'docs.google.com')
  assert.equal(preview.searchParams.get('url'), fileUrl)
  assert.equal(preview.searchParams.get('embedded'), '1')
  assert.equal(links.download, fileUrl)
})

test('keep restricted and parameterized links away from Google Viewer', () => {
  assert.equal(previewLinks({...book, accessType:'Lisensi Terbatas'})?.preview, fileUrl)
  for (const url of [fileUrl+'?token=test', 'https://localhost/test.pdf', 'https://example.org/download?id=1']) {
    assert.equal(previewLinks({...book,fileUrl:url})?.preview,url)
  }
})

test('Drive keeps its own preview and non-PDF files retain their original flow', () => {
  assert.equal(previewLinks({...book,fileUrl:'https://drive.google.com/uc?id=abc'})?.viewer,'drive')
  assert.equal(previewLinks({...book,format:'EPUB'}),null)
  assert.equal(previewLinks({...book,fileUrl:'javascript:void(0)'}),null)
})
