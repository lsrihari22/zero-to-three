// Tries company names on the public job boards that companies use for their own career pages, and keeps those that hire in India.
// Usage: node discover.mjs names.txt   (one name per line)
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const INDIA = /\bindia\b|bengaluru|bangalore|hyderabad|pune\b|chennai|mumbai|gurgaon|gurugram|noida|delhi|kolkata|ahmedabad|kochi|coimbatore|jaipur|indore|trivandrum|thiruvananthapuram/i
const get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'job-list/1.0' } })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}
const boards = {
  greenhouse: async (n) => (await get(`https://boards-api.greenhouse.io/v1/boards/${n}/jobs`)).jobs.map((j) => j.location?.name ?? ''),
  lever: async (n) => (await get(`https://api.lever.co/v0/postings/${n}?mode=json`)).map((j) => `${j.categories?.location} ${(j.categories?.allLocations ?? []).join(' ')}`),
  ashby: async (n) => (await get(`https://api.ashbyhq.com/posting-api/job-board/${n}`)).jobs.map((j) => `${j.location} ${(j.secondaryLocations ?? []).map((l) => l.location).join(' ')}`),
  smartrecruiters: async (n) => (await get(`https://api.smartrecruiters.com/v1/companies/${n}/postings?limit=100&country=in`)).content.map(() => 'India'),
}
const names = readFileSync(process.argv[2], 'utf8').split(/\s+/).filter(Boolean)
const known = existsSync('data/companies.json') ? JSON.parse(readFileSync('data/companies.json', 'utf8')) : []
const seen = new Set(known.map((c) => `${c.board}/${c.id}`))
const jobs = [...new Set(names)].flatMap((n) => Object.keys(boards).map((b) => [b, n])).filter(([b, n]) => !seen.has(`${b}/${n}`))
let done = 0
let found = 0
await Promise.all(Array.from({ length: 24 }, async () => {
  while (jobs.length) {
    const [board, id] = jobs.shift()
    try {
      const places = await boards[board](id)
      const india = places.filter((p) => INDIA.test(p)).length
      if (india) (known.push({ id, board, name: id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) }), (found += india))
    } catch {}
    done++
  }
}))
writeFileSync('data/companies.json', `[\n${known.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())).map((c) => `  ${JSON.stringify(c)}`).join(',\n')}\n]\n`)
console.log(`${done} tried. ${known.length} boards hire in India; the new ones have ${found} openings. Check the spelling of new names in data/companies.json.`)
