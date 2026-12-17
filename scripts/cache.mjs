import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((i) => i.isFile())
  .map((i) => (i.parentPath + '/' + i.name).replaceAll('\\', '/').slice(5))
  .filter((p) => !p.startsWith('offline/') && !['sw.js', '.nojekyll'].includes(p))
  .sort()

// Keep individual WebPs for direct URLs and for browsers without service workers.
// A small number of content-addressed packs is much faster to install on mobile.
const pictures = paths.filter((path) => path.startsWith('covers/') && path.endsWith('.webp'))
const files = paths.filter((p) => !pictures.includes(p)).map((p) => './' + p)
const packs = []
mkdirSync('dist/offline', { recursive: true })
const batch = 12
for (let i = 0; i < pictures.length; i += batch) {
  const group = pictures.slice(i, i + batch)
  const data = group.map((path) => readFileSync('dist/' + path))
  const payload = Buffer.concat(data)
  const digest = createHash('sha256').update(payload).digest('hex')
  const path = 'offline/' + digest.slice(0, 20) + '.bin'
  writeFileSync('dist/' + path, payload)
  packs.push({
    url: './' + path,
    digest,
    entries: group.map((path, idx) => ['./' + path, data[idx].length]),
  })
}

// Stamp the HTML and service worker with the same content fingerprint. Ignore
// a previous stamp so re-running this script on the same dist is deterministic.
const worker = readFileSync('scripts/worker.js', 'utf8')
const html = readFileSync('dist/index.html', 'utf8').replace(/ data-build="[^"]*"/, '')
const digest = (data) => createHash('sha256').update(data).digest('hex')
const manifest = files.map((path) => [
  path,
  digest(path === './index.html' ? html : readFileSync('dist/' + path)),
])
const revision = digest(worker + JSON.stringify([manifest, packs])).slice(0, 16)
const stamped = html.replace('<html ', '<html data-build="' + revision + '" ')
if (html === stamped) throw Error('Missing application root')
manifest.find(([path]) => path === './index.html')[1] = digest(stamped)
writeFileSync('dist/index.html', stamped)
writeFileSync(
  'dist/sw.js',
  worker
    .replace('__REV__', revision)
    .replace('__FILES__', JSON.stringify(manifest))
    .replace('__PACKS__', JSON.stringify(packs)),
)
writeFileSync('dist/.nojekyll', '')
