import assert from 'node:assert/strict'
import test from 'node:test'
import {parseCatalogCsv} from '../src/lib/catalogCsv'
import {collectCatalog} from '../src/lib/catalogPages'
import {appendUniquePosts} from '../src/lib/contentModel'

test('missing stock defaults to one, zero stays zero', () => {
  const rows = parseCatalogCsv('title,author,total_copies,available_copies\nA,B,,\nC,D,0,\nE,F,3,')
  assert.deepEqual(rows.map(r=>[r.total_copies,r.available_copies]),[['1','1'],['0','0'],['3','3']])
})
test('invalid stock and duplicate IDs fail before import', () => {
  for (const stock of ['0,1','2,3','-1,0','1.1,0','1e3,1']) {
    assert.throws(()=>parseCatalogCsv('title,author,total_copies,available_copies\nA,B,'+stock))
  }
  const row='\nA,B,01234567-0000-0000-0000-000000000001'
  assert.throws(()=>parseCatalogCsv('title,author,id'+row+row))
})
test('multi-line titles and escaped quotes survive import', () => {
  assert.equal(parseCatalogCsv('title,author\n"A, ""B""\nC",D')[0].title,'A, "B"\nC')
})
test('catalog includes all 1051 rows', async () => {
  const all = Array.from({length:1051},(_,i)=>({id:String(i)}))
  const {data} = await collectCatalog(async (p,n)=>({data:all.slice(p*n,p*n+n),hasMore:p*n+n<all.length,total:all.length}))
  assert.deepEqual(data,all)
})
test('partial or repeated pages cannot be exported', async () => {
  await assert.rejects(collectCatalog(async()=>({data:[],total:1,hasMore:true})))
  await assert.rejects(collectCatalog(async()=>({data:[{id:'1'},{id:'1'}],total:2,hasMore:false})))
})
test('remove duplicates within one community page',()=>{
  const post={id:'1'} as never
  assert.equal(appendUniquePosts([], [post,post]).length,1)
})
