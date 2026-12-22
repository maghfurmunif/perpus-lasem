export type Topic = { name: string; amount: number }
export type HomeStats = {
  titles: number | null
  categories: number | null
  members: number | null
  borrows: number | null
  reads: number | null
  downloads: number | null
  topics: Topic[]
}

export function activityTotal(stats: HomeStats | null) {
  if (stats?.borrows == null || stats.reads == null || stats.downloads == null) return null
  return stats.borrows + stats.reads + stats.downloads
}

export function collectionIntro(topics: Topic[]) {
  const names = topics.map(t => t.name)
  if (!names.length) return 'Jelajahi koleksi Perpustakaan Desa Lasem.'
  return 'Temukan bacaan dalam kategori ' + new Intl.ListFormat('id').format(names) + '.'
}
