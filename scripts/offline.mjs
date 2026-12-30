// Runs after `vite build`: writes dist/sw.js with the files to keep offline, and the list of this
// build's files that scripts/keep-previous-assets.mjs reads on the next deploy.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const all = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replace(/^dist\//, '/')).sort()
// Fonts for other alphabets are kept when a page first uses them
const otherAlphabet = /-(cyrillic|greek|vietnamese|latin-ext)[-\w]*\.woff2$/
const shell = all.filter((f) => /^\/(index\.html|manifest\.webmanifest|favicon\.svg|icon-192\.png)$/.test(f) || (f.startsWith('/assets/') && !otherAlphabet.test(f)))
if (!shell.includes('/index.html')) throw new Error('dist/index.html is missing. Run vite build first.')
if (!all.includes('/data/today.json')) throw new Error('dist/data/today.json is missing.')
const hash = createHash('sha256')
for (const f of shell) hash.update(f).update(readFileSync(`dist${f}`))
const id = hash.digest('hex').slice(0, 12)
const worker = readFileSync('src/sw.js', 'utf8').replace('__BUILD_ID__', id).replace('["__FILES__"]', JSON.stringify(shell.map((f) => (f === '/index.html' ? '/' : f))))
if (/__(BUILD_ID|FILES)__/.test(worker)) throw new Error("src/sw.js has changed: its placeholders weren't filled in.")
writeFileSync('dist/sw.js', worker)
writeFileSync('dist/asset-manifest.json', JSON.stringify({ build: id, assets: all.filter((f) => f.startsWith('/assets/')).map((f) => f.slice(1)) }))
const kb = (files) => Math.round(files.reduce((n, f) => n + readFileSync(`dist${f}`).length, 0) / 1024)
console.log(`Offline copy ${id}: ${shell.length} files, ${kb(shell)} KB. The whole site: ${all.length} files, ${Math.round(kb(all) / 1024)} MB`)
