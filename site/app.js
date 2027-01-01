/** @typedef {import('../src/collect.ts').Job} Job */
const $ = (id) => document.getElementById(id)
const SCALE = 8
const PAGE = 60
const DAY = 864e5
const TAB_EMPTY = {
  open: 'Nothing fits. Move the marker, or clear the search, city or kind of work.',
  new: 'Nothing new since you were last here. The list is read again every morning.',
  applied: 'When you apply for a job, press “I applied” next to it. It then stays here with its date, also after the company takes the posting down.',
  hidden: 'Jobs you hide come here, in case you change your mind.',
}
const STAGES = ['Applied', 'Interview', 'Offer', 'Rejected', 'No answer']

const load = (key, otherwise) => {
  try {
    return JSON.parse(localStorage.getItem(`z3.${key}`)) ?? otherwise
  } catch {
    return otherwise
  }
}
const save = (key, value) => {
  try {
    localStorage.setItem(`z3.${key}`, JSON.stringify(value))
  } catch {
    // Without storage the page still works, it only forgets.
  }
}

const asked = new URLSearchParams(location.search)
const state = {
  years: Number(asked.get('years') ?? load('years', 2)),
  skills: new Set(asked.has('skills') ? asked.get('skills').split(',').filter(Boolean) : load('skills', [])),
  city: asked.get('city') ?? '',
  kind: asked.get('kind') ?? '',
  sort: asked.get('sort') ?? 'new',
  search: '',
  tab: 'open',
  shown: PAGE,
  /** Jobs are kept whole, because a posting may be gone when one looks again. */
  applied: load('applied', {}),
  hidden: load('hidden', {}),
}
/** @type {Job[]} */
let jobs = []
/** The jobs that were known at the last visit, or null on the first one. */
let known = null

// ---- what is shown ----

const fits = (job) => job.min === null || job.min <= state.years + 0.5
const matched = (job) => job.skills.filter((s) => state.skills.has(s))
const words = (job) => `${job.title} ${job.company}`.toLowerCase()

function within(tab) {
  if (tab === 'applied') return Object.values(state.applied).toSorted((a, b) => b.on.localeCompare(a.on)).map((a) => a.job)
  if (tab === 'hidden') return Object.values(state.hidden)
  const open = jobs.filter((j) => !state.applied[j.id] && !state.hidden[j.id] && fits(j))
  return tab === 'new' ? open.filter(isNew) : open
}
const isNew = (job) => (known ? !known.has(job.id) : Date.now() - Date.parse(job.posted ?? job.seen) < 3 * DAY)

function chosen() {
  const wanted = state.search.toLowerCase().split(/\s+/).filter(Boolean)
  const list = within(state.tab).filter((j) => (!state.city || j.cities.includes(state.city)) && (!state.kind || j.kind === state.kind) && wanted.every((w) => words(j).includes(w)))
  if (state.tab === 'applied') return list
  const date = (j) => j.posted ?? j.seen
  const by = {
    new: () => 0,
    match: (a, b) => matched(b).length - matched(a).length,
    years: (a, b) => (a.min ?? 9) - (b.min ?? 9) || (a.max ?? 99) - (b.max ?? 99),
  }[state.sort]
  return list.toSorted((a, b) => by(a, b) || date(b).localeCompare(date(a)))
}

// ---- drawing ----

const make = (tag, attributes = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), attributes)
  node.append(...children.filter((c) => c !== null && c !== undefined))
  return node
}
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const yearsText = (n) => (n === 0 ? 'no experience yet' : n === SCALE ? `${n} years or more` : plural(n, 'year'))

function ago(date) {
  const days = Math.floor((Date.now() - Date.parse(date)) / DAY)
  if (days < 1) return 'today'
  if (days < 2) return 'yesterday'
  if (days < 45) return `${days} days ago`
  return days < 600 ? `${Math.round(days / 30.4)} months ago` : `${Math.round(days / 365)} years ago`
}

function askText(job) {
  if (job.min === null) return 'Does not say'
  if (job.min === 0 && job.max === null) return 'No experience needed'
  return job.max === null ? `${job.min}+ ${job.min === 1 ? 'year' : 'years'}` : `${job.min}–${job.max} years`
}

/** The years a job asks for, drawn to the scale of the ruler above. */
function bar(job) {
  const box = make('div', { className: 'bar' })
  const you = make('i', { className: 'you' })
  if (job.min === null) return (box.classList.add('silent'), box.append(you, make('span', { textContent: askText(job) })), box)
  const from = Math.min(job.min, SCALE)
  const to = Math.min(job.max ?? SCALE, SCALE)
  const range = make('b', { className: job.max === null ? 'open' : '' })
  range.style.left = `${(from / SCALE) * 100}%`
  range.style.width = `${(Math.max(to - from, 0.25) / SCALE) * 100}%`
  const label = make('span', { textContent: askText(job) })
  label.style.left = `${(from / SCALE) * 100}%`
  box.append(you, range, label)
  return box
}

function row(job) {
  const item = make('li', { className: 'job' })
  const applied = state.applied[job.id]
  const mine = new Set(matched(job))
  const gone = applied && jobs.length && !jobs.some((j) => j.id === job.id)
  const facts = [job.company, job.cities.slice(0, 4).join(', '), applied ? `applied ${ago(applied.on)}` : `posted ${ago(job.posted ?? job.seen)}`]
  const head = make('h2', {}, make('a', { href: job.url, target: '_blank', rel: 'noopener', textContent: job.title }), !applied && isNew(job) && known ? make('em', { textContent: 'New' }) : null, job.intern ? make('em', { className: 'quiet', textContent: 'Internship' }) : null)
  const skills = job.skills.length ? make('p', { className: 'has' }, ...job.skills.slice(0, 12).map((s) => make('span', { textContent: s, className: mine.has(s) ? 'mine' : '' }))) : null
  const act = (text, run) => make('button', { type: 'button', textContent: text, onclick: run })
  const acts = make('div', { className: 'acts' })
  if (state.tab === 'hidden') acts.append(act('Show again', () => (delete state.hidden[job.id], save('hidden', state.hidden), draw())))
  else if (applied) {
    const stage = make('select', { ariaLabel: `Where it stands with ${job.company}`, onchange: () => ((applied.stage = stage.value), save('applied', state.applied), draw()) }, ...STAGES.map((s) => make('option', { textContent: s, selected: s === (applied.stage ?? 'Applied') })))
    acts.append(stage, act('Not applied after all', () => (delete state.applied[job.id], save('applied', state.applied), draw())))
  } else
    acts.append(
      act('I applied', () => ((state.applied[job.id] = { on: new Date().toISOString(), stage: 'Applied', job }), save('applied', state.applied), draw())),
      act('Hide', () => ((state.hidden[job.id] = job), save('hidden', state.hidden), draw())),
    )
  const waiting = applied && (applied.stage ?? 'Applied') === 'Applied' && Date.now() - Date.parse(applied.on) > 8 * DAY
  item.append(
    make('div', { className: 'what' }, head, make('p', { className: 'facts', textContent: facts.join(' · ') }), waiting ? make('p', { className: 'nudge', textContent: gone ? 'The posting is gone. Ask once what became of it, then move on.' : 'More than a week without an answer. A short message to a recruiter or an engineer there often helps.' }) : null, skills, acts),
    make('div', { className: 'ask' }, bar(job), job.quote && !job.quote.startsWith('Title:') ? make('q', { textContent: job.quote }) : null),
  )
  return item
}

function draw() {
  document.documentElement.style.setProperty('--you', `${(state.years / SCALE) * 100}%`)
  $('reading').textContent = yearsText(state.years)
  $('years').setAttribute('aria-valuetext', yearsText(state.years))
  for (const button of document.querySelectorAll('[data-tab]')) {
    button.setAttribute('aria-pressed', String(button.dataset.tab === state.tab))
    button.querySelector('span').textContent = jobs.length ? String(within(button.dataset.tab).length) : ''
  }
  const list = chosen()
  const silent = list.filter((j) => j.min === null).length
  const over = state.tab === 'open' ? jobs.filter((j) => !fits(j)).length : 0
  $('count').textContent = list.length
    ? `${plural(list.length, 'job')}${silent && state.tab !== 'applied' ? `. ${silent === 1 ? 'One does' : `${silent} do`} not say how many years they want` : ''}${over ? `. ${over} more ask for over ${state.years + 0.5} years` : ''}.`
    : TAB_EMPTY[state.tab]
  $('jobs').replaceChildren(...list.slice(0, state.shown).map(row))
  $('more').hidden = list.length <= state.shown
  $('more').textContent = `Show ${Math.min(PAGE, list.length - state.shown)} more`
}

// ---- choices ----

function remember() {
  save('years', state.years)
  save('skills', [...state.skills])
  const query = new URLSearchParams()
  query.set('years', String(state.years))
  if (state.skills.size) query.set('skills', [...state.skills].join(','))
  for (const key of ['city', 'kind']) if (state[key]) query.set(key, state[key])
  if (state.sort !== 'new') query.set('sort', state.sort)
  history.replaceState(null, '', `?${query.toString().replaceAll('%2C', ',')}`)
}

function options(select, first, values, now) {
  select.replaceChildren(make('option', { value: '', textContent: first }), ...values.map(([name, n]) => make('option', { value: name, textContent: `${name} (${n})`, selected: name === now })))
}
const tally = (lists) => Object.entries(lists.flat().reduce((sum, x) => ((sum[x] = (sum[x] ?? 0) + 1), sum), {})).sort((a, b) => b[1] - a[1])

function start(list) {
  jobs = list.jobs
  const last = load('known', null)
  known = last && new Set(last.ids)
  // “New” means new since the last day on which one was here, so that a reload does not empty it.
  const today = new Date().toDateString()
  if (!last) save('known', { day: today, ids: jobs.map((j) => j.id), next: null })
  else if (last.day !== today) {
    known = new Set(last.next ?? last.ids)
    save('known', { day: today, ids: [...known], next: jobs.map((j) => j.id) })
  }
  const count = new Set(jobs.map((j) => j.company)).size
  $('lead').textContent = `${jobs.length} jobs at ${count} companies, picked from ${list.read.toLocaleString('en-IN')} software openings on the career pages of ${list.companies} companies. Last read ${ago(list.updated)}. Each one quotes the line that says how many years they want.`
  options($('city'), 'Every city', tally(jobs.map((j) => j.cities)), state.city)
  options($('kind'), 'All kinds of work', tally(jobs.map((j) => [j.kind])), state.kind)
  const skills = tally(jobs.map((j) => j.skills)).map(([name]) => name)
  const first = [...new Set([...state.skills, ...skills.slice(0, matchMedia('(max-width: 52rem)').matches ? 9 : 18)])]
  const chip = (name) => {
    const box = make('input', { type: 'checkbox', checked: state.skills.has(name), onchange: () => (state.skills[box.checked ? 'add' : 'delete'](name), box.checked && state.sort === 'new' && state.skills.size === 1 && ((state.sort = 'match'), ($('sort').value = 'match')), remember(), draw()) })
    return make('label', {}, box, name)
  }
  const rest = skills.filter((s) => !first.includes(s))
  const all = make('button', { type: 'button', textContent: `${rest.length} more`, onclick: () => all.replaceWith(...rest.map(chip)) })
  $('skills').replaceChildren(...first.map(chip), ...(rest.length ? [all] : []))
  draw()
}

$('years').value = String(state.years)
$('sort').value = state.sort
$('years').addEventListener('input', () => ((state.years = Number($('years').value)), remember(), draw()))
for (const key of ['city', 'kind', 'sort']) $(key).addEventListener('change', () => ((state[key] = $(key).value), (state.shown = PAGE), remember(), draw()))
$('search').addEventListener('input', () => ((state.search = $('search').value), (state.shown = PAGE), draw()))
$('more').addEventListener('click', () => ((state.shown += PAGE), draw()))
for (const button of document.querySelectorAll('[data-tab]')) button.addEventListener('click', () => ((state.tab = button.dataset.tab), (state.shown = PAGE), draw()))
$('download').addEventListener('click', () => {
  const cell = (text) => `"${String(text ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`
  const rows = Object.values(state.applied).toSorted((a, b) => a.on.localeCompare(b.on)).map(({ on, stage, job }) => [on.slice(0, 10), stage, job.company, job.title, job.cities.join(', '), askText(job), job.url])
  const text = [['Applied on', 'Stage', 'Company', 'Title', 'City', 'Asks for', 'Link'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
  const link = make('a', { href: URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv' })), download: 'my-applications.csv' })
  link.click()
  URL.revokeObjectURL(link.href)
})

draw()
try {
  const answer = await fetch('jobs.json')
  if (!answer.ok) throw new Error(String(answer.status))
  start(await answer.json())
} catch {
  $('count').textContent = 'The list could not be loaded. Check your connection and load the page again.'
}
