import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((i) => i.isFile())
  .map((i) => (i.parentPath + '/' + i.name).replaceAll('\\', '/').slice(5))
  .sort()
const worker = readFileSync('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(worker)
for (const p of paths) hash.update(p).update(readFileSync('dist/' + p))
writeFileSync(
  'dist/sw.js',
  worker
    .replace('__REV__', hash.digest('hex').slice(0, 12))
    .replace('__FILES__', JSON.stringify(paths.map((x) => './' + x))),
)
writeFileSync('dist/.nojekyll', '')
