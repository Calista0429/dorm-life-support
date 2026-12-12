// End-to-end walkthrough of the two-roommate flow against the REAL stack (backend + Vite dev server, no MSW).
//
// Usage: npm run walkthrough   (from web/)
//
// Prerequisites: backend on :8080 with first-run bootstrap (admin Lin Xiao / lin / password123, Qinghe Residence,
// Building 3, room 602) on an EMPTY database and profile `local-storage`; `npm run dev` serving the web app.
// The script registers Zhou through an invite, so it can run only once per fresh database. See the README.
//
// Env: WALKTHROUGH_BASE_URL (default http://localhost:5173), WALKTHROUGH_OUT (default web/.walkthrough),
//      WALKTHROUGH_LIN_ACCOUNT / WALKTHROUGH_LIN_PASSWORD (default lin / password123).
// Exits non-zero on the first failed assertion.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const BASE = (process.env.WALKTHROUGH_BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '')
const OUT = process.env.WALKTHROUGH_OUT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.walkthrough')
const LIN = { account: process.env.WALKTHROUGH_LIN_ACCOUNT ?? 'lin', password: process.env.WALKTHROUGH_LIN_PASSWORD ?? 'password123' }
const ZHOU = { name: 'Zhou Yu', account: 'zhou', password: 'password123' }
const TIMEOUT = 15_000

// 1x1 transparent PNG, written to a temp file at run time (no binary fixtures in the repo).
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

let tmp
let receipt

class Failure extends Error {}
let current = 'setup'
const check = (cond, msg) => {
  if (!cond) throw new Failure(msg)
}
const shot = async (page, name) => {
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: true })
  console.log(`   screenshot ${file}`)
}
/** Waits for a Playwright expectation-like promise and rewrites a timeout into a clear assertion message. */
const see = async (what, promise) => {
  try {
    return await promise
  } catch (e) {
    throw new Failure(`Expected ${what}. (${String(e.message).split('\n')[0]})`)
  }
}
const visible = (page, text, opts = {}) => see(`visible text ${text}`, page.getByText(text, { exact: false, ...opts }).first().waitFor({ state: 'visible', timeout: TIMEOUT }))
const onUrl = (page, re) => see(`URL matching ${re}`, page.waitForURL(re, { timeout: TIMEOUT }))
const step = async (n, name, fn) => {
  current = `Step ${n}: ${name}`
  console.log(`\n${current}`)
  await fn()
  console.log('   PASS')
}

async function login(page, { account, password }) {
  await page.goto(`${BASE}/login`)
  await page.getByLabel('Account').fill(account)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in to your room' }).click()
  await onUrl(page, /\/rooms\/\d+/)
  return Number(new URL(page.url()).pathname.match(/\/rooms\/(\d+)/)[1])
}

async function pickOption(page, label, option) {
  await page.getByLabel(label).click()
  await page.getByRole('option', { name: option }).click()
}

/** Zhou records an expense split equally across everyone in the room. Returns the new expense id. */
async function addExpense(page, roomId, { title, amount, withReceipt = false }) {
  await page.goto(`${BASE}/rooms/${roomId}/expenses/new`)
  await page.getByLabel('Expense name *').fill(title)
  await page.getByLabel('Total amount (CNY) *').fill(amount)
  await pickOption(page, 'Category *', 'Utilities')
  if (withReceipt) {
    await page.getByLabel('Receipt file').setInputFiles(receipt)
    await visible(page, 'receipt.png')
  }
  await page.getByRole('button', { name: 'Request confirmation' }).click()
  await visible(page, 'Confirmation requested')
  await onUrl(page, /\/expenses\/\d+\/created/)
  return Number(new URL(page.url()).pathname.match(/expenses\/(\d+)\/created/)[1])
}

/** Lin's row in the Member shares table must show a Confirmed share confirmation and a Settled payment, and nothing pending. */
async function expectLinShare(page, when) {
  const row = page.getByRole('table', { name: 'Member shares' }).getByRole('row').filter({ hasText: 'Lin Xiao' })
  await see(`Lin Xiao's row in Member shares ${when}`, row.waitFor({ state: 'visible', timeout: TIMEOUT }))
  const cells = row.getByRole('cell')
  const [confirmation, payment] = [(await cells.nth(2).innerText()).trim(), (await cells.nth(3).innerText()).trim()]
  check(confirmation === 'Confirmed', `Lin's share confirmation ${when} should be "Confirmed", got "${confirmation}"`)
  check(payment.startsWith('Settled'), `Lin's payment ${when} should be Settled, got "${payment}"`)
  check(!/Pending|Awaiting/.test(`${confirmation} ${payment}`), `Lin's share ${when} should have no pending badge`)
}

const moneyIn = (text, re) => text.match(re)?.[1]

let browser
let exitCode = 0
const allPages = []
try {
  mkdirSync(OUT, { recursive: true })
  tmp = mkdtempSync(path.join(tmpdir(), 'tongshe-walkthrough-'))
  receipt = path.join(tmp, 'receipt.png')
  writeFileSync(receipt, Buffer.from(PNG_BASE64, 'base64'))
  current = 'launching the browser'
  try {
    browser = await chromium.launch()
  } catch (e) {
    throw new Failure(`Could not launch Chromium. Try: npx playwright install chromium. (${String(e.message).split('\n')[0]})`)
  }
  const lin = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const zhou = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  for (const c of [lin, zhou]) {
    c.setDefaultTimeout(TIMEOUT)
    c.on('page', (p) => allPages.push(p))
  }
  const linPage = await lin.newPage()
  const zhouPage = await zhou.newPage()
  let roomId
  let expenseId
  let inviteCode

  await step(1, 'Lin signs in, opens Room & members and generates an invite', async () => {
    roomId = await login(linPage, LIN)
    await linPage.goto(`${BASE}/rooms/${roomId}/members`)
    await visible(linPage, 'We live in Room 602')
    await visible(linPage, 'Qinghe Residence · Building 3')
    await visible(linPage, 'Lin Xiao')
    await linPage.getByRole('button', { name: 'Invite a roommate' }).click()
    const code = linPage.locator('code[aria-label^="Invite code "]')
    await see('an invite code in the dialog', code.waitFor({ state: 'visible', timeout: TIMEOUT }))
    inviteCode = (await code.textContent()).trim()
    check(/^[A-Z0-9]{6}$/.test(inviteCode), `invite code should be 6 letters or digits, got "${inviteCode}"`)
    await visible(linPage, 'Expires')
    await shot(linPage, '01-invite')
    await linPage.keyboard.press('Escape')
  })

  await step(2, 'Zhou joins through the invite and registers', async () => {
    await zhouPage.goto(`${BASE}/join?code=${inviteCode}`)
    await visible(zhouPage, 'Qinghe Residence · Building 3, Room 602')
    await visible(zhouPage, 'Admin: Lin Xiao')
    await zhouPage.getByLabel('Name').fill(ZHOU.name)
    await zhouPage.getByLabel('Phone or student ID').fill(ZHOU.account)
    await zhouPage.getByLabel('Password', { exact: true }).fill(ZHOU.password)
    await zhouPage.getByLabel('Confirm password').fill(ZHOU.password)
    await shot(zhouPage, '02-join')
    await zhouPage.getByRole('button', { name: 'Join Room 602' }).click()
    await onUrl(zhouPage, new RegExp(`/rooms/${roomId}`))
    await linPage.goto(`${BASE}/rooms/${roomId}/members`)
    await visible(linPage, 'Zhou Yu')
  })

  await step(3, 'Zhou adds "December electricity" 248.60 with a PNG receipt, split equally', async () => {
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/new`)
    await visible(zhouPage, 'Add a shared expense')
    await zhouPage.getByLabel('Expense name *').fill('December electricity')
    await zhouPage.getByLabel('Total amount (CNY) *').fill('248.60')
    await pickOption(zhouPage, 'Category *', 'Utilities')
    await zhouPage.getByLabel('Receipt file').setInputFiles(receipt)
    await visible(zhouPage, 'receipt.png')
    await visible(zhouPage, '124.30')
    await shot(zhouPage, '03a-expense-form')
    await zhouPage.getByRole('button', { name: 'Request confirmation' }).click()
    await visible(zhouPage, 'Confirmation requested')
    await onUrl(zhouPage, /\/expenses\/\d+\/created/)
    expenseId = Number(new URL(zhouPage.url()).pathname.match(/expenses\/(\d+)\/created/)[1])
    await shot(zhouPage, '03b-expense-created')
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}`)
    await visible(zhouPage, '248.60')
    const body = await zhouPage.locator('body').innerText()
    check(/124\.30/.test(body), 'each share should be 124.30')
  })

  await step(4, 'Lin sees the task, confirms, records the payment and sees Awaiting verification', async () => {
    await linPage.goto(`${BASE}/rooms/${roomId}`)
    const tasks = linPage.getByRole('region', { name: /today's tasks/i })
    await see('"December electricity" in Start with today\'s tasks', tasks.getByText('December electricity').first().waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(linPage, '04a-overview-tasks')
    await tasks.getByRole('link').first().click()
    await onUrl(linPage, new RegExp(`/expenses/${expenseId}$`))
    await linPage.getByRole('button', { name: /Confirm my .*124\.30 share/ }).click()
    await see('a Confirmed share badge', linPage.getByText('Confirmed', { exact: true }).first().waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(linPage, '04b-confirmed')
    await linPage.getByRole('link', { name: 'Record payment' }).click()
    await onUrl(linPage, new RegExp(`/expenses/${expenseId}/pay`))
    await visible(linPage, 'Record an external payment')
    await visible(linPage, 'Tongshe does not transfer funds')
    await linPage.getByRole('checkbox').click()
    await shot(linPage, '04c-record-payment')
    await linPage.getByRole('button', { name: 'Submit payment record' }).click()
    await onUrl(linPage, new RegExp(`/expenses/${expenseId}/paid`))
    await visible(linPage, 'Payment record submitted')
    await visible(linPage, 'Awaiting verification')
    await shot(linPage, '04d-payment-submitted')
  })

  await step(5, 'Zhou verifies; the share and summary show Settled', async () => {
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}`)
    await visible(zhouPage, 'Awaiting verification')
    await shot(zhouPage, '05a-before-verify')
    await zhouPage.getByRole('button', { name: /Verify received from Lin Xiao/ }).click()
    await see('Settled on the share table', zhouPage.getByRole('table', { name: 'Member shares' }).getByText('Settled').first().waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(zhouPage, '05b-verified')
    await linPage.goto(`${BASE}/rooms/${roomId}`)
    await visible(linPage, 'Settled ¥ 124.30')
    await visible(linPage, 'To pay ¥ 0.00')
    await linPage.goto(`${BASE}/rooms/${roomId}/expenses`)
    await see('a Settled row in the ledger', linPage.getByRole('row').filter({ hasText: 'December electricity' }).getByText('Settled').waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(linPage, '05c-ledger-settled')
  })

  await step(6, 'Zhou edits the title (confirmation stays), the amount is locked', async () => {
    // Before the edit: Lin's row in the share table is Confirmed and Settled.
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}`)
    await expectLinShare(zhouPage, 'before the title edit')
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}/edit`)
    await visible(zhouPage, 'This expense has payments. Void it and add a corrected one.')
    const amount = zhouPage.getByLabel('Total amount (CNY) *')
    check(await amount.isDisabled(), 'the amount input should be disabled once a payment exists')
    check(await zhouPage.getByLabel('Paid by *').isDisabled(), 'the payer select should be disabled once a payment exists')
    await shot(zhouPage, '06a-edit-locked')
    await zhouPage.getByLabel('Expense name *').fill('December electricity (corrected)')
    await zhouPage.getByRole('button', { name: 'Save changes' }).click()
    await onUrl(zhouPage, new RegExp(`/expenses/${expenseId}$`))
    await visible(zhouPage, 'December electricity (corrected)')
    await expectLinShare(zhouPage, 'after the title edit (Zhou view)')
    await shot(zhouPage, '06b-title-edited')
    await linPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}`)
    await visible(linPage, 'December electricity (corrected)')
    await expectLinShare(linPage, 'after the title edit (Lin view)')
    check((await linPage.getByRole('button', { name: /Confirm my/ }).count()) === 0, "Lin's confirmation should survive a title edit (Confirm button reappeared)")
  })

  await step(7, 'Zhou voids it with a reason; banner and copy-as-new work', async () => {
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}`)
    await zhouPage.getByRole('button', { name: 'Void', exact: true }).click()
    await zhouPage.getByLabel('Reason').fill('Wrong month')
    await shot(zhouPage, '07a-void-dialog')
    await zhouPage.getByRole('button', { name: 'Void expense' }).click()
    await visible(zhouPage, 'This expense was voided: Wrong month')
    await visible(zhouPage, 'Settle any payments already made directly in WeChat')
    await see('a Voided badge', zhouPage.getByText('Voided', { exact: true }).first().waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(zhouPage, '07b-voided')
    await zhouPage.getByRole('link', { name: 'Copy as new expense' }).click()
    await onUrl(zhouPage, /\/expenses\/new\?copyFrom=\d+/)
    await see('the copied title prefilled', zhouPage.getByLabel('Expense name *').waitFor({ state: 'visible', timeout: TIMEOUT }))
    const copiedTitle = await zhouPage.getByLabel('Expense name *').inputValue()
    check(copiedTitle.includes('December electricity'), `copy should prefill the title, got "${copiedTitle}"`)
    check((await zhouPage.getByLabel('Total amount (CNY) *').inputValue()) === '248.60', 'copy should prefill the amount 248.60')
    await shot(zhouPage, '07c-copy-as-new')
  })

  await step(8, 'A stale tab shows "Expense updated"', async () => {
    const id = await addExpense(zhouPage, roomId, { title: 'Water bill', amount: '60.00' })
    const detail = `${BASE}/rooms/${roomId}/expenses/${id}`
    const stale = await lin.newPage()
    const fresh = await lin.newPage()
    await stale.goto(detail)
    await fresh.goto(detail)
    for (const p of [stale, fresh]) await p.getByRole('button', { name: /Confirm my .*30\.00 share/ }).waitFor({ state: 'visible' })
    // Zhou changes the title, which bumps the expense version under both open Lin tabs.
    await zhouPage.goto(`${detail}/edit`)
    await zhouPage.getByLabel('Expense name *').fill('Water bill (Dec)')
    await zhouPage.getByRole('button', { name: 'Save changes' }).click()
    await visible(zhouPage, 'Water bill (Dec)')
    await stale.getByRole('button', { name: /Confirm my .*30\.00 share/ }).click()
    await see('the Expense updated card in the stale tab', stale.getByRole('heading', { name: 'Expense updated' }).waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(stale, '08a-stale-tab')
    await stale.getByRole('button', { name: 'View latest expense' }).click()
    await visible(stale, 'Water bill (Dec)')
    // The freshly loaded tab was also stale; reloading it then confirming succeeds.
    await fresh.reload()
    await fresh.getByRole('button', { name: /Confirm my .*30\.00 share/ }).click()
    await see('Lin\'s share confirmed after reload', fresh.getByText('Confirmed', { exact: true }).first().waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(fresh, '08b-confirmed-after-reload')
  })

  await step('cross-check', 'Overview and ledger numbers agree', async () => {
    await linPage.goto(`${BASE}/rooms/${roomId}`)
    const ledgerCard = linPage.getByRole('region', { name: /expenses$/ })
    await see('the overview ledger card', ledgerCard.waitFor({ state: 'visible', timeout: TIMEOUT }))
    await visible(linPage, 'My share')
    const o = await ledgerCard.innerText()
    const oTotal = moneyIn(await ledgerCard.locator('h2 + p').innerText(), /¥\s?([\d,]+\.\d{2})/)
    const oShare = moneyIn(o, /My share ¥\s?([\d,]+\.\d{2})/)
    const oToPay = moneyIn(o, /To pay ¥\s?([\d,]+\.\d{2})/)
    await shot(linPage, '09a-overview')
    await linPage.goto(`${BASE}/rooms/${roomId}/expenses`)
    await visible(linPage, 'Shared spending this month')
    const l = await linPage.locator('main').innerText()
    const lTotal = moneyIn(l, /Shared spending this month\s*¥\s?([\d,]+\.\d{2})/)
    const lPer = moneyIn(l, /¥\s?([\d,]+\.\d{2}) per person/)
    const lOutstanding = moneyIn(l, /My outstanding balance\s*¥\s?([\d,]+\.\d{2})/)
    await shot(linPage, '09b-ledger')
    check(oTotal === lTotal, `month total differs: overview ${oTotal} vs ledger ${lTotal}`)
    check(oShare === lPer, `my share differs: overview ${oShare} vs ledger per-person ${lPer}`)
    check(oToPay === lOutstanding, `to pay differs: overview ${oToPay} vs ledger outstanding ${lOutstanding}`)
    // Absolute values for this flow: only "Water bill" (60.00, two members) counts; the voided December bill does not.
    check(oTotal === '60.00', `the voided expense should not count; expected a month total of 60.00, got ${oTotal}`)
    check(oShare === '30.00', `expected my share 30.00 on the overview, got ${oShare}`)
    check(oToPay === '30.00', `expected to pay 30.00 on the overview, got ${oToPay}`)
    check(lPer === '30.00' && lOutstanding === '30.00', `expected ledger per-person and outstanding 30.00, got ${lPer} and ${lOutstanding}`)
    console.log(`   overview == ledger: total ${oTotal}, my share ${oShare}, to pay ${oToPay}`)
  })

  console.log('\nWalkthrough PASSED')
} catch (e) {
  exitCode = 1
  for (const [i, p] of allPages.entries()) await p.screenshot({ path: path.join(OUT, `FAILED-page${i}.png`), fullPage: true }).catch(() => {})
  console.error(`\nWalkthrough FAILED at ${current}\n${e instanceof Failure ? e.message : e.stack}`)
} finally {
  await browser?.close()
  if (tmp) rmSync(tmp, { recursive: true, force: true })
}
process.exit(exitCode)
