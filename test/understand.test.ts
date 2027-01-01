import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wanted } from '../src/boards.ts'
import { cities, experience, kind, skills, TOO_HIGH } from '../src/understand.ts'

const years = (text: string, title = 'Software Engineer') => {
  const { min, max } = experience(title, text)
  return [min, max]
}

test('reads the usual ways to ask for years', () => {
  assert.deepEqual(years('• 3–6 years in backend engineering with production systems'), [3, 6])
  assert.deepEqual(years('- 4 to 8 years of production engineering experience'), [4, 8])
  assert.deepEqual(years('Work Experience : 3 - 5 Years'), [3, 5])
  assert.deepEqual(years('2+ years experience automating and deploying systems'), [2, null])
  assert.deepEqual(years('Minimum of 2+ years of relevant experience'), [2, null])
  assert.deepEqual(years('Overall 10+ years of proven mastery of manual software testing methods'), [10, null])
  assert.deepEqual(years("5+ years' experience working in a mature data engineering team"), [5, null])
  assert.deepEqual(years('At least two years of professional experience'), [2, null])
  assert.deepEqual(years('0-2 yrs of experience in Java'), [0, 2])
  assert.deepEqual(years('You bring three (3) or more years of experience in QA'), [3, null])
  assert.deepEqual(years('1.5+ years of experience with React'), [1.5, null])
})

test('ranges with two digits stay whole', () => {
  assert.deepEqual(years('Experience: 10–13 Years'), [10, 13])
  assert.deepEqual(years('7–12 years of cybersecurity experience'), [7, 12])
  assert.deepEqual(years('6 - 10 years of experience in support'), [6, 10])
  assert.deepEqual(years('7–10+ years of Salesforce development experience'), [7, 10])
  assert.deepEqual(years('three (3) to five (5) years of experience'), [3, 5])
})

test('some titles are out of reach whatever the text says', () => {
  for (const title of ['Senior Manager - Technical Solutions', 'Staff Engineer', 'Lead Developer', 'Solutions Architect']) assert.ok(TOO_HIGH.test(title), title)
  for (const title of ['Member of Technical Staff', 'Senior Software Engineer', 'SDE 2']) assert.ok(!TOO_HIGH.test(title), title)
})

test('the total counts, not the part', () => {
  assert.deepEqual(years('10+ years of engineering experience, including 5+ years in DevOps'), [10, null])
  assert.deepEqual(years('1+ years of experience with Kafka\n4+ years of experience in software development'), [4, null])
})

test('what is only nice to have does not count', () => {
  assert.deepEqual(years('1–3 years of software development experience\n[Preferred] 5+ years customer-facing experience'), [1, 3])
})

test('years that are not about the applicant', () => {
  for (const text of [
    'We are disrupting an industry that has not seen any innovation in over 50 years.',
    'We ensure reliability for years to come.',
    'Nium issues over 50 million card tokens every year',
    'The consulting function at ClickHouse is less than a year old',
    'Our company was founded 12 years ago and has 9 years of experience in payments',
    'Equity with 4 years vesting and a 1 year cliff',
    'A 4 year degree in computer science',
    'For over 20 years we have been building software for banks',
  ]) assert.deepEqual(years(text), [null, null], text)
})

// Sentences from real postings that were misread when a sample was checked by hand.
test('years on a line of their own, and after words it did not know', () => {
  assert.deepEqual(years('Skills: C++, CAN\n3 to 6 years\nB.E/M.E'), [3, 6])
  assert.deepEqual(years('B.E/M.E\n5-7 Years'), [5, 7])
  assert.deepEqual(years('8 ~ 12 years'), [8, 12])
  assert.deepEqual(years('10- - 13 Years'), [10, 13])
  assert.deepEqual(years('3 to 6 yrs as an FDE, Solutions or Customer Engineer'), [3, 6])
  assert.deepEqual(years('5+ years in ML systems, with 2+ years authoring production CUDA kernels'), [5, null])
  assert.deepEqual(years('4+ years running production database infrastructure'), [4, null])
  assert.deepEqual(years('[12+]/[8+] years of professional software development experience'), [8, null])
  assert.deepEqual(years('For over 20 years, Acme has empowered teams to work\n3–5 years of experience in data engineering'), [3, 5])
  assert.deepEqual(years('Celebrating 15 Years of Acme Research Labs – Industry-leading software\n5+ years of experience'), [5, null])
  assert.deepEqual(years('Voted best place to work three years running.'), [null, null])
  assert.deepEqual(years('A degree in a related field.5+ years of experience in MLOps with at least 2 years in DevOps'), [5, null])
  assert.deepEqual(years('EXPERIENCE - 3 to 12 years, level set by experience\nFor lead candidates: 8 or more years, experience delivering software'), [3, 12])
  assert.deepEqual(years('1.5 years of experience'), [1.5, null])
})

test('“ideally” is about the words after it', () => {
  assert.deepEqual(years('Proven experience (at least 5 years) in software development, ideally in backend\nAt least 3 years of hands-on experience with Kubernetes'), [5, null])
  assert.deepEqual(years('2+ years of experience with Java\nIdeally 5+ years of experience in a bank'), [2, null])
})

test('the title decides when it says something', () => {
  assert.deepEqual(years('5+ years of experience', 'Backend Developer (1-3 years)'), [1, 3])
  assert.equal(experience('Software Engineer Intern', 'Join us.').min, 0)
  assert.equal(experience('SDE I - Payments', '').min, 0)
  assert.equal(experience('SDE II', '').min, null)
  assert.equal(experience('Software Engineer I-Frontend', '').min, null)
  assert.equal(experience('Engineer', '', 'entry_level').min, 0)
})

test('quotes what it read', () => {
  assert.equal(experience('Engineer', 'About you\n• 2+ years of experience with Go').quote, '2+ years of experience with Go')
  const long = `${'Words before that. '.repeat(3)}We want somebody with a strong interest in data and at least 3 years of experience in Python, who ${'likes long sentences and '.repeat(8)}`
  assert.ok(experience('Engineer', long).quote!.length < 190)
  assert.match(experience('Engineer', long).quote!, /3 years/)
})

test('software jobs only', () => {
  for (const title of ['Software Engineer', 'SDE-2, Backend', 'Data Analyst', 'QA Engineer', 'Member of Technical Staff', 'Machine Learning Engineer', 'Android Developer', 'Site Reliability Engineer']) assert.ok(wanted(title), title)
  for (const title of ['Sales Engineer', 'Account Executive', 'Product Manager, AI', 'Technical Recruiter', 'Content Writer', 'Mechanical Engineer', 'Solutions Partner Manager', 'Learning & Development Partner – Data Engineering', 'Principal Product Specialist (Web Security)', 'Curriculum Developer', 'Product Management - AI Product']) assert.ok(!wanted(title), title)
})

test('skills, cities and kinds', () => {
  assert.deepEqual(skills('Engineer', 'Java, JavaScript and Go, or Rust. Ready to go live.', 'X'), ['Java', 'JavaScript', 'Go', 'Rust'])
  assert.deepEqual(skills('Engineer', 'We go to market fast. SQL', 'X'), ['SQL'])
  assert.deepEqual(skills('Engineer', 'MongoDB and Kafka', 'MongoDB'), ['Kafka'])
  assert.deepEqual(cities(['Bangalore, India', 'Gurugram'], false), ['Bengaluru', 'Delhi NCR'])
  assert.deepEqual(cities(['India - Remote'], false), ['Remote'])
  assert.equal(kind('Software Engineer, Backend'), 'Backend')
  assert.equal(kind('Data Engineer'), 'Data')
  assert.equal(kind('Software Development Engineer'), 'Software')
  assert.equal(kind('Cloud Support Engineer'), 'Support')
  assert.equal(kind('Software Engineer (Java) - Research Data Platform'), 'Data')
  assert.equal(kind('Threat Research Engineer'), 'Security')
})
