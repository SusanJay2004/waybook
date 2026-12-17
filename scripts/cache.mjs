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

const worker = readFileSync('scripts/worker.js', 'utf8')
  .replace('__FILES__', JSON.stringify(files))
  .replace('__PACKS__', JSON.stringify(packs))
const hash = createHash('sha256').update(worker)
for (const p of files) hash.update(p).update(readFileSync('dist/' + p))
writeFileSync('dist/sw.js', worker.replace('__REV__', hash.digest('hex').slice(0, 12)))
writeFileSync('dist/.nojekyll', '')
