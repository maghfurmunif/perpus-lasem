export async function collectCatalog<T extends {id: string}>(
  fetchPage: (page: number, size: number) => Promise<{data:T[];total:number;hasMore:boolean}>
) {
  const data: T[] = []
  let total = -1
  for (let page = 0; ; page++) {
    const result = await fetchPage(page, 100)
    if (page === 0) total = result.total
    data.push(...result.data)
    if (!result.hasMore) break
    if (result.data.length !== 100) throw new Error('Halaman katalog tidak lengkap.')
  }
  if (data.length !== total || new Set(data.map(b => b.id)).size !== total)
    throw new Error('Katalog berubah saat dimuat. Silakan coba lagi.')
  return {data, live: true}
}

