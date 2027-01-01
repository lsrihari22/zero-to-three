/**
 * Reads every company's board and writes site/jobs.json, feed.xml and post.txt.
 * Usage: collect [--previous <file or address of the last jobs.json>]
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { INDIA, read, wanted, type Company, type Posting } from './boards.ts'
import { feed, post } from './share.ts'
import { cities, experience, kind, SENIOR, skills, TOO_HIGH, type Kind } from './understand.ts'

export interface Job {
  id: string
  company: string
  title: string
  url: string
  cities: string[]
  kind: Kind
  skills: string[]
  /** Null if the posting names no number. */
  min: number | null
  max: number | null
  quote: string | null
  intern: boolean
  /** The day the company published it, and the day it was first seen here. */
  posted: string | null
  seen: string
}

export interface List {
  updated: string
  companies: number
  /** Software openings in India that were read, whatever they ask for. */
  read: number
  failed: string[]
  jobs: Job[]
}

const LIMIT = 3

/** The jobs of a day's postings that belong in the list. What has been open for more than three years is not waiting for anybody. */
export function choose(postings: Posting[], before: Map<string, Job>, today: string): { jobs: Job[]; read: number } {
  const jobs = new Map<string, Job>()
  let count = 0
  const oldest = new Date(Date.parse(today) - 3 * 365 * 864e5).toISOString().slice(0, 10)
  for (const p of postings) {
    const title = p.title.replace(/[_\s]+/g, ' ').trim()
    if (!INDIA.test(p.places.join(' ')) || !wanted(title)) continue
    count++
    if (p.posted && p.posted < oldest) continue
    if (TOO_HIGH.test(title)) continue
    const ask = experience(title, p.text, p.intern ? 'internship' : p.level)
    if (ask.min === null ? SENIOR.test(title) : ask.min > LIMIT) continue
    const job: Job = {
      id: p.id, company: p.company, title, url: p.url, cities: cities(p.places.filter((place) => INDIA.test(place)), p.remote), kind: kind(title), skills: skills(title, p.text, p.company),
      min: ask.min, max: ask.max, quote: ask.quote, intern: p.intern || /\bintern(ship)?\b/i.test(title), posted: p.posted, seen: before.get(p.id)?.seen ?? today,
    }
    // Companies post the same job once for each city or team.
    const key = `${job.company}|${job.title.toLowerCase()}|${job.quote}`
    const twin = jobs.get(key)
    if (twin) twin.cities = [...new Set([...twin.cities, ...job.cities])]
    else jobs.set(key, job)
  }
  return { jobs: [...jobs.values()], read: count }
}

async function previous(from: string | undefined): Promise<List | null> {
  try {
    if (from?.startsWith('http')) {
      const answer = await fetch(from, { signal: AbortSignal.timeout(20_000) })
      return answer.ok ? ((await answer.json()) as List) : null
    }
    const file = from ?? 'site/jobs.json'
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as List) : null
  } catch {
    return null
  }
}

export async function collect(from?: string): Promise<List> {
  const companies: Company[] = JSON.parse(readFileSync('data/companies.json', 'utf8'))
  const last = await previous(from)
  const before = new Map(last?.jobs.map((j) => [j.id, j]))
  const today = new Date().toISOString().slice(0, 10)
  const postings: Posting[] = []
  const failed: string[] = []
  const queue = [...companies]
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let company = queue.shift(); company; company = queue.shift())
        try {
          postings.push(...(await read(company)))
        } catch (error) {
          failed.push(company.name)
          console.error(`${company.name}: ${(error as Error).message}`)
        }
    }),
  )
  if (failed.length > companies.length / 3) throw new Error(`${failed.length} of ${companies.length} boards did not answer. The old list stays.`)
  const { jobs, read: count } = choose(postings, before, today)
  // A board that did not answer today keeps the jobs it had.
  for (const job of last?.jobs ?? []) if (failed.includes(job.company) && !jobs.some((j) => j.id === job.id)) jobs.push(job)
  jobs.sort((a, b) => (b.posted ?? b.seen).localeCompare(a.posted ?? a.seen) || a.company.localeCompare(b.company))
  const list: List = { updated: new Date().toISOString(), companies: new Set(companies.map((c) => c.name)).size, read: count, failed, jobs }
  mkdirSync('site', { recursive: true })
  writeFileSync('site/jobs.json', JSON.stringify(list))
  writeFileSync('site/feed.xml', feed(list))
  writeFileSync('site/post.txt', post(list, last ? today : null))
  return list
}

if (process.argv[1]?.endsWith('collect.ts')) {
  const at = process.argv.indexOf('--previous')
  const list = await collect(at > 0 ? process.argv[at + 1] : undefined)
  const said = list.jobs.filter((j) => j.min !== null)
  console.log(`${list.read} software openings in India at ${list.companies} companies. ${said.length} ask for ${LIMIT} years or less, ${list.jobs.length - said.length} do not say.`)
}
