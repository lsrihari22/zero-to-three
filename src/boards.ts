/** Reads the public job boards behind companies' career pages. All of them are documented and need no key. */
export interface Posting {
  id: string
  company: string
  title: string
  places: string[]
  url: string
  /** Date on which the company published it, if the board tells. */
  posted: string | null
  team: string | null
  remote: boolean
  text: string
  /** The board's own word for the level, e.g. SmartRecruiters' `entry_level`. */
  level: string | null
  intern: boolean
}

export interface Company {
  id: string
  board: 'greenhouse' | 'lever' | 'ashby' | 'smartrecruiters'
  name: string
}

export const INDIA =
  /\bindia\b|bengaluru|bangalore|hyderabad|\bpune\b|chennai|mumbai|gurgaon|gurugram|noida|\bdelhi\b|kolkata|ahmedabad|kochi|cochin|coimbatore|jaipur|indore|trivandrum|thiruvananthapuram|mysuru|mysore|mohali|chandigarh|bhubaneswar|vadodara|nagpur|visakhapatnam/i

async function get(url: string): Promise<any> {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(40_000), headers: { 'user-agent': 'zero-to-three/1.0 (job list)' } })
      if (answer.ok) return await answer.json()
      if (answer.status < 500 && answer.status !== 429) throw Object.assign(new Error(`${answer.status} from ${new URL(url).host}`), { final: true })
      throw new Error(`${answer.status} from ${new URL(url).host}`)
    } catch (error) {
      if (attempt === 3 || (error as { final?: boolean }).final) throw error
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt))
    }
  }
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…' }
const decode = (text: string) => text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, name: string) => (name[0] === '#' ? String.fromCodePoint(name[1]!.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1))) : (NAMED[name.toLowerCase()] ?? all)))

/** Text of an HTML description, with a line for every paragraph and list item. */
export function plain(html: string): string {
  return decode(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<\/?(p|div|li|ul|ol|h\d|br|tr|section)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n[ \n]*/g, '\n')
    .trim()
}

const day = (value: string | number | null | undefined) => (value ? new Date(value).toISOString().slice(0, 10) : null)

export async function read(company: Company): Promise<Posting[]> {
  const { id, board } = company
  const base = { company: company.name, team: null, posted: null, level: null, remote: false, intern: false }

  if (board === 'greenhouse') {
    const { jobs } = await get(`https://boards-api.greenhouse.io/v1/boards/${id}/jobs?content=true`)
    return jobs.map((j: any): Posting => ({
      ...base, id: `gh-${id}-${j.id}`, title: j.title, places: [j.location?.name ?? ''], url: j.absolute_url, posted: day(j.first_published),
      team: j.departments?.[0]?.name ?? null, remote: /remote/i.test(j.location?.name ?? ''), text: plain(decode(j.content ?? '')),
    }))
  }
  if (board === 'lever') {
    const jobs = await get(`https://api.lever.co/v0/postings/${id}?mode=json`)
    return jobs.map((j: any): Posting => ({
      ...base, id: `lv-${id}-${j.id}`, title: j.text, places: [...new Set<string>([j.categories?.location, ...(j.categories?.allLocations ?? [])].filter(Boolean))], url: j.hostedUrl,
      posted: day(j.createdAt), team: j.categories?.team ?? null, remote: j.workplaceType === 'remote', intern: /intern/i.test(j.categories?.commitment ?? ''),
      text: [j.descriptionPlain, ...(j.lists ?? []).map((l: any) => `${l.text}\n${plain(l.content)}`), j.additionalPlain].filter(Boolean).join('\n'),
    }))
  }
  if (board === 'ashby') {
    const { jobs } = await get(`https://api.ashbyhq.com/posting-api/job-board/${id}`)
    return jobs.filter((j: any) => j.isListed !== false).map((j: any): Posting => ({
      ...base, id: `ab-${id}-${j.id}`, title: j.title, places: [j.location, ...(j.secondaryLocations ?? []).map((l: any) => l.location)].filter(Boolean), url: j.jobUrl,
      posted: day(j.publishedAt), team: j.department ?? j.team ?? null, remote: Boolean(j.isRemote) && j.workplaceType !== 'Hybrid', intern: j.employmentType === 'Intern', text: j.descriptionPlain ?? plain(j.descriptionHtml ?? ''),
    }))
  }
  const list: any[] = []
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = await get(`https://api.smartrecruiters.com/v1/companies/${id}/postings?limit=100&offset=${offset}&country=in`)
    list.push(...page.content)
    if (list.length >= page.totalFound || !page.content.length) break
  }
  const out: Posting[] = []
  const queue = list.filter((j) => wanted(j.name)) // Each description is a request of its own, so ask only for software jobs.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let j = queue.shift(); j; j = queue.shift()) {
        const full = await get(`https://api.smartrecruiters.com/v1/companies/${id}/postings/${j.id}`)
        const sections = full.jobAd?.sections ?? {}
        out.push({
          ...base, id: `sr-${id}-${j.id}`, title: j.name, places: [[j.location?.city, 'India'].filter(Boolean).join(', ')], url: full.postingUrl ?? `https://jobs.smartrecruiters.com/${id}/${j.id}`,
          posted: day(j.releasedDate), team: j.department?.label ?? null, remote: Boolean(j.location?.remote), level: j.experienceLevel?.id ?? null, intern: /intern/i.test(j.typeOfEmployment?.id ?? ''),
          text: [sections.jobDescription?.text, sections.qualifications?.text, sections.additionalInformation?.text].filter(Boolean).map(plain).join('\n'),
        })
      }
    }),
  )
  return out
}

/** True for jobs in which one mostly writes software, tests it, runs it or works with data. */
export function wanted(title: string): boolean {
  const yes =
    /\b(software|developer|sde|sdet|sde-?\d|swe|back-?end|front-?end|full-?stack|programmer|devops|sre|site reliability|platform engineer|cloud engineer|infrastructure engineer|data engineer|data scientist|data analyst|analytics engineer|machine learning|ml|ai|mlops|deep learning|nlp|computer vision|research engineer|applied scientist|qa|quality assurance|test(ing)? engineer|automation engineer|android|ios|mobile|flutter|react|java|python|golang|node|web|security engineer|embedded|firmware|systems? engineer|forward deployed|implementation engineer|integration engineer|solutions? engineer|support engineer|technical support|database|dba|blockchain|member of technical staff|mts|quant(itative)? (developer|researcher|engineer)|engineer(ing)? intern|technology intern|graduate engineer|engineer(,| -| –| i+\b| \d|$))/i
  const no =
    /\b(sales|account (executive|manager)|marketing|recruit\w*|talent|hr\b|human resources|legal|counsel|finance|accountant|payroll|content|writer|designer|design lead|product manager|program manager|project manager|customer success|business development|operations (manager|executive|associate)|director|vp|vice president|head of|chief|mechanical|civil|electrical|hardware|manufacturing|supply chain|procurement|facilities|driver|warehouse|trainer|teacher|calibration|hydraulics?|semiconductor|logistics|planner|airbags?|motorcycle|hw developer|plc|component design|industry automation|stability test|electrification|function responsible|tutor|annotat\w*|moderator|sourcer|partner(ship)?s?|learning (&|and) development|product (management|specialist|owner|analyst|marketing)|curriculum|(?<!and )compliance(?! engineer)|verification specialist|instructor|mentor|business analyst|audit\w*|tax|partner(ship)?s? manager|pre-?sales|evangelist)\b/i
  return yes.test(title) && !no.test(title)
}
