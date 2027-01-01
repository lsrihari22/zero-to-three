/** Shows the site on this computer. Collects first if the list is missing or older than twelve hours. */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { collect } from './collect.ts'

const age = existsSync('site/jobs.json') ? Date.now() - Date.parse(JSON.parse(readFileSync('site/jobs.json', 'utf8')).updated) : Infinity
if (age > 12 * 36e5) {
  console.log('Reading the career pages. This takes about half a minute.')
  await collect()
}
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' }
const port = Number(process.env.PORT ?? 4303)
createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url!, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html'
  const file = join('site', path)
  if (path.startsWith('..') || !existsSync(file) || !statSync(file).isFile()) return void response.writeHead(404).end('Not found')
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
  createReadStream(file).pipe(response)
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
