export function driveLinks(value?: string) {
  if (!value) return null
  let url: URL
  try { url = new URL(value) } catch { return null }
  if (!['https:', 'http:'].includes(url.protocol)) return null
  const drive = url.hostname === 'drive.google.com'
  const downloadHost = url.hostname === 'drive.usercontent.google.com'
  const pathId = drive && url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/)?.[1]
  const queryLink = (drive && /^\/(?:open|uc|download)\/?$/.test(url.pathname))
    || (downloadHost && url.pathname === '/download')
  const id = pathId || (queryLink && url.searchParams.get('id'))
  if (!id || !/^[\w-]+$/.test(id)) return null
  const base = 'https://drive.google.com/file/d/' + id
  const key = url.searchParams.get('resourcekey')
  const suffix = key ? 'resourcekey=' + encodeURIComponent(key) : ''
  return {
    preview: base + '/preview' + (suffix ? '?' + suffix : ''),
    view: base + '/view' + (suffix ? '?' + suffix : ''),
    download: 'https://drive.google.com/uc?export=download&id=' + id + (suffix ? '&' + suffix : '')
  }
}
