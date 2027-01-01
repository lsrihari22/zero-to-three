/** Works out from a posting what it asks for: years of experience, skills, and where. */
export interface Ask {
  /** Fewest years they ask for. Null if the posting does not say. */
  min: number | null
  max: number | null
  /** The words that say so, as written, or how else it was worked out. */
  quote: string | null
}

const WORDS: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15 }
const N = String.raw`(\d{1,2}(?:\.\d)?|${Object.keys(WORDS).join('|')})`
const YEARS = new RegExp(String.raw`(?<![\d$₹]|\d\.)${N}\s*(?:\(\d+\)\s*)?(?:\+|plus)?\]?\s*(?:(?:-\s*-|-|–|—|~|to|or|and)\s*(?:\(\d+\)\s*)?${N}\s*)?(?:\(\d+\)\s*)?(?:\+|plus|or more)?\s*(?:of\s+)?(?:years?|yrs?)\b`, 'gi')
const ASKS = /experience|mastery|testing|\bexp\b|hands-on|expertise|background|\bwork(ed|ing)?\b|industry|professional|building|develop|engineering|programming|coding|in (a |an )?(software|back|front|full|data|devops|sre|cloud|machine|security|test|qa|support|production|similar|related|the field)|\bas an? (?!company|startup|team|business|group)/i
const ABOUT_THEM = /\b(we have|we've|we were|our (company|team|customers|journey|founders|history)|founded|established|ago|(years?|yrs?) old|over (the )?(last|past)|in (the )?(last|past|next)|for (over|more than|nearly) \d+|million|billion|vesting|cliff|leave|parental|warranty|every year|per year|a year|years? (in a row|running(?=\s*([.,;!)]|$))|to come)|no(t seen any)? innovation|degree program|[345][- ]year (degree|bachelor|course|program)|track record of .{0,20}growth|celebrat\w*|anniversary|bond|tenure|notice|under \d+ years of age|years of age|combined|for (lead|senior|staff|principal) (candidates|hires|level))\b/i
// “5+ years in software, ideally with Kafka” asks for the five: there, “ideally” is about what follows.
const IDEALLY = /\bideally\b[^,;]{0,40}$/i
const EXTRA = /\b(preferred|nice[- ]to[- ]have|bonus|good[- ]to[- ]have|a plus|desirable|would be great)\b/i

const number = (text: string) => WORDS[text.toLowerCase()] ?? Number(text)

export const JUNIOR = /\b(intern(ship)?|trainee|fresher|new grad(uate)?|graduate|junior|jr|entry[- ]level|early[- ]career|apprentice|campus|university|sde[- ]?(1|i)|swe[- ]?(1|i)|engineer[- ]+(i|1)|developer[- ]+(i|1)|associate (software|data|product|cloud|devops|qa|test|systems?|support|security|machine|ml|ai|site|frontend|backend|full)|(software|data|qa|cloud|security) engineer(ing)?,? associate)\b(?![-–])/i
export const SENIOR = /\b(senior|sr|staff|principal|lead|leader|architect|manager|head|director|distinguished|fellow|expert|sde[- ]?(3|4|iii|iv)|engineer[- ]+(iii|iv|v|3|4|5)|mts[- ]?[345]|specialist (master|leader))\b/i

/** Titles that are out of reach at three years, whatever number the text mentions (“3+ years as a manager”). */
export const TOO_HIGH = /\b(principal|lead|leader|architect|manager|head|director|distinguished|fellow|vp|(?<!technical )staff)\b/i

/** Sentences of a posting. A list item is one. */
function sentences(text: string): string[] {
  return text.split(/\n+|(?<=[a-z)][.!?;])\s+(?=[A-Z•-])/).map((s) => s.replace(/^[\s•·*▪●○–—-]+/, '').trim()).filter(Boolean)
}

export function experience(title: string, text: string, level: string | null = null): Ask {
  const found: { min: number; max: number | null; quote: string; extra: boolean }[] = []
  const look = (sentence: string, sure: boolean, heading: string) => {
    for (const match of sentence.matchAll(YEARS)) {
      const around = sentence.slice(Math.max(0, match.index - 90), match.index + match[0].length + 90)
      // Some companies write the years on a line of their own: “3 to 6 years”.
      const alone = match[0].trim().length >= sentence.replace(/[\s.:*]+$/, '').length && !ABOUT_THEM.test(heading)
      if (ABOUT_THEM.test(around) || (!sure && !alone && !/\d\s*\+|at least|minimum/i.test(match[0] + sentence.slice(Math.max(0, match.index - 15), match.index)) && !ASKS.test(around) && !/experience|qualification|requirement/i.test(heading))) continue
      const a = number(match[1]!)
      const b = match[2] === undefined ? null : number(match[2])
      const [min, max] = b !== null && b < a ? [b, a] : [a, b]
      if (min > 25) continue
      found.push({ min, max, quote: shorten(sentence, match.index, match[0].length), extra: EXTRA.test(sentence) || IDEALLY.test(sentence.slice(0, match.index)) || /preferred|nice|bonus|good to have/i.test(heading) })
    }
  }
  look(title, true, '')
  if (!found.length) {
    let heading = ''
    for (const sentence of sentences(text)) {
      look(sentence, false, heading)
      if (sentence.length < 70 && !/[.!?]$/.test(sentence) && !/\d/.test(sentence)) heading = sentence
    }
  }
  // “5+ years in all, 2 of them with Kafka” asks for five. What would only be nice to have counts if nothing else is said.
  const must = found.filter((f) => !f.extra)
  const best = (must.length ? must : found).toSorted((a, b) => b.min - a.min)[0]
  if (best) return { min: best.min, max: best.max, quote: best.quote }
  if (JUNIOR.test(title)) return { min: 0, max: null, quote: `Title: ${title}` }
  if (level === 'internship' || level === 'entry_level') return { min: 0, max: null, quote: 'Marked as entry level by the company' }
  return { min: null, max: null, quote: null }
}

/** About 150 characters around the number, cut at words. */
function shorten(sentence: string, at: number, length: number): string {
  if (sentence.length <= 170) return sentence
  const from = Math.max(0, at - 50)
  const to = Math.min(sentence.length, at + length + 100)
  const start = from === 0 ? 0 : sentence.indexOf(' ', from) + 1
  const end = to === sentence.length ? to : sentence.lastIndexOf(' ', to)
  return `${start ? '… ' : ''}${sentence.slice(start, end)}${end < sentence.length ? ' …' : ''}`
}

const SKILLS: [string, RegExp][] = [
  ['Python', /\bpython\b/i], ['Java', /\bjava\b(?!\s*script)/i], ['JavaScript', /\bjavascript\b|\bes6\b/i], ['TypeScript', /\btypescript\b/i], ['Go', /\bgolang\b|\bGo\b(?=[,/) ]|$)(?! (to|live|beyond|above|through|deep|for|the|from|into|and|on|out|back|ahead|further)\b)/], ['C++', /\bc\+\+/i], ['C#/.NET', /\bc#|\.net\b/i], ['Rust', /\brust\b/i], ['Kotlin', /\bkotlin\b/i], ['Swift', /\bswift(ui)?\b/i], ['Scala', /\bscala\b/i], ['Ruby', /\bruby\b/i], ['PHP', /\bphp\b|\blaravel\b/i],
  ['React', /\breact(\.?js)?\b(?! native)/i], ['React Native', /\breact native\b/i], ['Angular', /\bangular\b/i], ['Vue', /\bvue(\.?js)?\b/i], ['Next.js', /\bnext\.?js\b/i], ['Node.js', /\bnode\.?js\b|\bnode\b(?=[,/ ])/i], ['Flutter', /\bflutter\b/i], ['Android', /\bandroid\b/i], ['iOS', /\bios\b/i],
  ['Spring', /\bspring( ?boot)?\b/i], ['Django', /\bdjango\b/i], ['FastAPI', /\bfastapi\b/i], ['SQL', /\bsql\b/i], ['PostgreSQL', /\bpostgres(ql)?\b/i], ['MySQL', /\bmysql\b/i], ['MongoDB', /\bmongo(db)?\b/i], ['Redis', /\bredis\b/i], ['Elasticsearch', /\belastic ?search\b|\bopensearch\b/i], ['Kafka', /\bkafka\b/i], ['Spark', /\bspark\b/i], ['Airflow', /\bairflow\b/i], ['Snowflake', /\bsnowflake\b/i],
  ['AWS', /\baws\b|amazon web services/i], ['GCP', /\bgcp\b|google cloud/i], ['Azure', /\bazure\b/i], ['Docker', /\bdocker\b/i], ['Kubernetes', /\bkubernetes\b|\bk8s\b/i], ['Terraform', /\bterraform\b/i], ['Linux', /\blinux\b/i],
  ['Machine learning', /\bmachine learning\b|\bdeep learning\b/i], ['LLMs', /\bllms?\b|generative ai|\bgen ?ai\b/i], ['PyTorch', /\bpytorch\b/i], ['Selenium', /\bselenium\b/i], ['Playwright', /\bplaywright\b/i], ['Salesforce', /\bsalesforce\b.{0,40}\b(develop|admin|apex)|\bapex\b/i], ['Distributed systems', /\bdistributed systems?\b/i],
]

export function skills(title: string, text: string, company: string): string[] {
  const all = `${title}\n${text}`
  // A company's own name is in all of its postings and says nothing about the job.
  return SKILLS.filter(([name, pattern]) => name.toLowerCase() !== company.toLowerCase() && pattern.test(all)).map(([name]) => name)
}

const CITIES: [string, RegExp][] = [
  ['Bengaluru', /bengaluru|bangalore/i], ['Hyderabad', /hyderabad/i], ['Pune', /\bpune\b/i], ['Chennai', /chennai/i], ['Mumbai', /mumbai/i], ['Delhi NCR', /gurgaon|gurugram|noida|\bdelhi\b|\bncr\b|faridabad|ghaziabad/i], ['Kolkata', /kolkata/i], ['Ahmedabad', /ahmedabad|gandhinagar/i], ['Kochi', /kochi|cochin/i], ['Thiruvananthapuram', /trivandrum|thiruvananthapuram/i], ['Coimbatore', /coimbatore/i], ['Jaipur', /jaipur/i], ['Indore', /indore/i], ['Mysuru', /mysuru|mysore/i], ['Chandigarh', /chandigarh|mohali/i],
]

export function cities(places: string[], remote: boolean): string[] {
  const text = places.join(' | ')
  const found = CITIES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name)
  if (remote || /remote/i.test(text)) found.push('Remote')
  return found.length ? found : ['India']
}

export type Kind = 'Backend' | 'Frontend' | 'Full stack' | 'Mobile' | 'Data' | 'AI and ML' | 'DevOps and SRE' | 'Testing' | 'Security' | 'Support' | 'Software'

export function kind(title: string): Kind {
  const rules: [Kind, RegExp][] = [
    ['Testing', /\b(qa|quality|test|testing|tester|sdet|automation engineer)\b/i], ['Mobile', /\b(android|ios|mobile|flutter|react native)\b/i], ['Full stack', /full[- ]?stack/i], ['Frontend', /front[- ]?end|\bui\b|\breact\b|\bangular\b|\bweb developer\b/i],
    ['Security', /\b(security|threat|secops|devsecops|forensics)\b/i], ['Support', /\b(support|technical services|solutions?|implementation|integration|forward deployed|customer)\b/i],
    ['AI and ML', /\b(machine learning|ml|mlops|ai|deep learning|nlp|computer vision|data scien\w+|applied scien\w+|research (engineer|scientist)|quantitative researcher)\b/i], ['Data', /\bdata\b(?! cent)|\banalytics\b|\bdatabase\b|\bdba\b|\bbi\b/i],
    ['Backend', /back[- ]?end|\bjava\b|\bpython\b|\bgo(lang)?\b|\bnode\b/i], ['DevOps and SRE', /\b(devops|sre|reliab?i?lity|infra(structure)?|cloud|platform|platformops|dataops|operations|data cent\w+)\b/i],
  ]
  return rules.find(([, pattern]) => pattern.test(title))?.[0] ?? 'Software'
}
