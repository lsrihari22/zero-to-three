import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Posting } from '../src/boards.ts'
import { choose, type Job, type List } from '../src/collect.ts'
import { feed, post } from '../src/share.ts'

const posting = (more: Partial<Posting>): Posting => ({ id: 'a', company: 'Acme', title: 'Software Engineer', places: ['Pune, India'], url: 'https://example.com/a', posted: '2026-12-30', team: null, remote: false, text: '2+ years of experience with Java', level: null, intern: false, ...more })
const pick = (...list: Partial<Posting>[]) => choose(list.map(posting), new Map(), '2027-01-01').jobs

test('keeps software jobs in India that ask for three years or less', () => {
  assert.equal(pick({}).length, 1)
  assert.equal(pick({ places: ['Berlin'] }).length, 0)
  assert.equal(pick({ text: '5+ years of experience' }).length, 0)
  assert.equal(pick({ title: 'Engineering Manager', text: '3+ years of experience as a manager' }).length, 0)
  assert.equal(pick({ title: 'Embedded_Software_Architect' }).length, 0)
  assert.equal(pick({ posted: '2019-01-01' }).length, 0)
})

test('a job without a number stays unless its title is a senior one', () => {
  assert.equal(pick({ text: 'Join us.' })[0]!.min, null)
  assert.equal(pick({ text: 'Join us.', title: 'Senior Software Engineer' }).length, 0)
})

test('the same job in two cities is one job', () => {
  const jobs = pick({ id: 'a' }, { id: 'b', places: ['Bengaluru'] })
  assert.equal(jobs.length, 1)
  assert.deepEqual(jobs[0]!.cities, ['Pune', 'Bengaluru'])
})

test('remembers when a job was first seen', () => {
  const before = new Map([['a', { seen: '2026-12-01' } as Job]])
  assert.equal(choose([posting({})], before, '2027-01-01').jobs[0]!.seen, '2026-12-01')
  assert.equal(choose([posting({ id: 'c' })], before, '2027-01-01').jobs[0]!.seen, '2027-01-01')
})

test('the feed and the post', () => {
  const list: List = { updated: '', companies: 1, read: 2, failed: [], jobs: pick({ title: 'C++ & <b>Java</b> Developer' }, { id: 'b', title: 'SDE I', text: '', company: 'Beta' }) }
  assert.match(feed(list), /C\+\+ &#38; &#60;b&#62;Java/)
  const text = post(list, '2027-01-01')
  assert.match(text, /^2 new software jobs/)
  assert.ok(text.indexOf('Beta') < text.indexOf('Acme'), 'no experience comes first')
  assert.equal(post(list, '2027-01-02'), 'Nothing new today.\n')
})
