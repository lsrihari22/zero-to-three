import type { Job, List } from './collect.ts'

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
export const years = (job: Pick<Job, 'min' | 'max'>) =>
  job.min === null ? 'no number given' : job.min === 0 && job.max === null ? 'no experience needed' : `${job.min}${job.max === null ? '+' : `–${job.max}`} ${job.min === 1 && job.max === null ? 'year' : 'years'}`

/** An RSS feed of the newest 60, for a feed reader or a bot. */
export function feed(list: List): string {
  const items = list.jobs
    .filter((j) => j.min !== null)
    .toSorted((a, b) => b.seen.localeCompare(a.seen))
    .slice(0, 60)
    .map((j) => `<item><title>${escape(`${j.company}: ${j.title} (${years(j)}, ${j.cities.join(', ')})`)}</title><link>${escape(j.url)}</link><guid isPermaLink="false">${escape(j.id)}</guid><pubDate>${new Date(j.seen).toUTCString()}</pubDate><description>${escape(j.quote ?? '')}</description></item>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Zero to Three</title><link>https://lsrihari22.github.io/zero-to-three/</link><description>Software jobs in India that ask for three years or less</description>${items.join('\n')}</channel></rss>\n`
}

/** A post for X about what is new today: at most five jobs, each from another company, the least experience first. */
export function post(list: List, today: string | null): string {
  const fresh = list.jobs.filter((j) => j.min !== null && (today === null ? (j.posted ?? '') >= new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10) : j.seen === today))
  if (!fresh.length) return 'Nothing new today.\n'
  const picked: Job[] = []
  for (const job of fresh.toSorted((a, b) => a.min! - b.min! || Number(a.kind === 'Support') - Number(b.kind === 'Support'))) if (picked.length < 5 && !picked.some((p) => p.company === job.company)) picked.push(job)
  const lines = picked.map((j) => `• ${j.company}: ${j.title.replace(/ ?[-–(|,].*$/, '')}, ${years(j)}, ${j.cities[0]}`)
  const count = fresh.length === 1 ? '1 new software job' : `${fresh.length} new software jobs`
  return `${count} in India that ${fresh.length === 1 ? 'asks' : 'ask'} for 3 years or less:\n\n${lines.join('\n')}\n\nRead from the companies' own career pages.\n`
}
