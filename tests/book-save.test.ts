import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseCatalogCsv } from '../src/lib/catalogCsv'
import { categoryName, categories, bookDetails, bookSaveError } from '../src/lib/bookSave'

test('initial categories match the original schema', () => {
  const sql = readFileSync('supabase/schema.sql','utf8')
  assert.ok(sql.includes("check (category in ('" + categories.join("','") + "'))"))
})

test('Candi Pustaka keeps its topic as a tag', () => {
  const topic = 'Literasi Anak & Budaya'
  assert.throws(() => bookDetails(topic as never, ''), /kategori/)
  assert.deepEqual(bookDetails('Edukasi', topic + ', ' + topic), {category:'Edukasi',tags:[topic]})
})

test('save errors distinguish category, ISBN, missing column and access', () => {
  for(const [code,message,expected] of [
    ['23514','books_category_check','Kategori'], ['23505','books_isbn_key','ISBN'],
    ['PGRST204','published_at','Kolom'], ['42501','permission denied','Akses']
  ]) assert.ok(bookSaveError({code,message}).message.includes(expected))
})

test('new category is available in forms and CSV after registration', () => {
  const name = categoryName('  Literasi   Anak & Budaya ')
  const options = [...categories, name]
  assert.equal(bookDetails(name, '', options).category, 'Literasi Anak & Budaya')
  const csv = 'title,author,category\nCandi Pustaka,BRIN,literasi anak & budaya'
  assert.throws(() => parseCatalogCsv(csv), /tambahkan kategori/)
  assert.equal(parseCatalogCsv(csv, options)[0].category, name)
})

test('invalid category names are rejected', () => {
  for (const value of [' ', ' sEmUa ', 'a'.repeat(81)]) assert.throws(() => categoryName(value))
})
