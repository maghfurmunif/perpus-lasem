import test from 'node:test'
import assert from 'node:assert/strict'
import { activityTotal, collectionIntro } from '../src/lib/homeStats'

const stats = {titles: 0, categories: 5, members: 0, reads: 0, downloads: 0, borrows: 0, topics: []}
test('empty database and unavailable counters are distinct', () => {
  assert.equal(activityTotal(stats), 0)
  assert.equal(activityTotal(null), null)
  assert.equal(activityTotal({...stats, borrows: null}), null)
})
test('activity includes click counters and actual loans', () => {
  assert.equal(activityTotal({...stats, reads: 25, downloads: 8, borrows: 2}), 35)
})
test('home description uses current published topics', () => {
  const intro = collectionIntro([{name:'Literasi Anak & Budaya',amount:2},{name:'Sejarah',amount:1}])
  assert.match(intro,/Literasi Anak & Budaya dan Sejarah/)
  assert.doesNotMatch(collectionIntro([]),/pertanian|UMKM/)
})
