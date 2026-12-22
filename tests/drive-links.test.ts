import test from 'node:test'
import assert from 'node:assert/strict'
import { driveLinks } from '../src/lib/driveLinks'

test('Drive links always open a preview before an explicit download', () => {
  for (const path of ['uc?export=download&id=ABC-12_x','open?id=ABC-12_x','file/d/ABC-12_x/view?usp=sharing','file/u/0/d/ABC-12_x/preview']) {
    const links = driveLinks('https://drive.google.com/' + path)
    assert.equal(links?.preview, 'https://drive.google.com/file/d/ABC-12_x/preview')
    assert.equal(links?.download, 'https://drive.google.com/uc?export=download&id=ABC-12_x')
  }
})
test('preserve resource keys without forwarding unrelated parameters', () => {
  const links = driveLinks('https://drive.usercontent.google.com/download?id=x&resourcekey=abc&confirm=t')
  assert.equal(links?.view,'https://drive.google.com/file/d/x/view?resourcekey=abc')
  assert.equal(links?.preview,'https://drive.google.com/file/d/x/preview?resourcekey=abc')
  assert.equal(links?.download,'https://drive.google.com/uc?export=download&id=x&resourcekey=abc')
})
test('ignore other hosts, missing IDs, folders and invalid IDs', () => {
  for (const url of ['https://example.org/book.pdf','https://drive.google.com.example.org/open?id=x','https://drive.google.com/uc','https://drive.google.com/drive/folders/x','https://drive.google.com/open?id=a%2Fb','']) assert.equal(driveLinks(url),null)
})
