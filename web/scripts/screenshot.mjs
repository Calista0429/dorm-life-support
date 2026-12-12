// Usage: node web/scripts/screenshot.mjs <url-or-path> <out.png>
// A bare path (e.g. /expenses) is resolved against http://localhost:5173.
import { chromium } from 'playwright'

const [target, out] = process.argv.slice(2)
if (!target || !out) {
  console.error('Usage: node web/scripts/screenshot.mjs <url-or-path> <out.png>')
  process.exit(2)
}
const url = /^[a-z]+:\/\//i.test(target) ? target : `http://localhost:5173${target.startsWith('/') ? '' : '/'}${target}`

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.screenshot({ path: out })
  console.log(`Saved ${out} (${url})`)
} finally {
  await browser.close()
}
