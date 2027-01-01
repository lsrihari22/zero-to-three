// Takes the preview picture for links and the one in the README. Needs site/jobs.json.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright-core'
const server = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', 'src/serve.ts'], { env: { ...process.env, PORT: '4398' } })
await new Promise((resolve) => server.stdout.on('data', (d) => String(d).includes('http://') && resolve()))
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
await page.goto('http://localhost:4398/?years=2&skills=Python,Java&sort=match')
await page.waitForSelector('.job')
await page.screenshot({ path: 'docs/screenshot.png' })
await page.setViewportSize({ width: 1200, height: 630 })
await page.addStyleTag({ content: `.about, .tools, .lead, .count { display: none } h1 { max-width: 20ch; font-size: 74px } .top { padding-top: 34px } .ruler { margin-top: 34px; border: 0 } .reading { font-size: 30px }` })
await page.screenshot({ path: 'site/og.png' })
await browser.close()
server.kill()
