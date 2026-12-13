// End-to-end walkthrough of the two-roommate flow against the REAL stack (backend + Vite dev server, no MSW).
//
// Usage: npm run walkthrough   (from web/)
//
// Prerequisites: backend on :8080 with first-run bootstrap (admin Lin Xiao / lin / password123, Qinghe Residence,
// Building 3, room 602) on an EMPTY database and profile `local-storage`; `npm run dev` serving the web app.
// The script registers Zhou through an invite (and later makes him leave, rejoin and reset his password), so it can run only once per fresh database. See the README.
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

/** The debtor confirms their share (if still needed) and records the payment; the payer then verifies it. */
async function settleShare(debtorPage, payerPage, roomId, expenseId, debtorName, { confirmFirst = false } = {}) {
  await debtorPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}`)
  await see('the Member shares table', debtorPage.getByRole('table', { name: 'Member shares' }).waitFor({ state: 'visible', timeout: TIMEOUT }))
  const confirm = debtorPage.getByRole('button', { name: /Confirm my .*share/ })
  if (confirmFirst || (await confirm.count()) > 0) {
    await confirm.click()
    await see('a Confirmed share badge', debtorPage.getByText('Confirmed', { exact: true }).first().waitFor({ state: 'visible', timeout: TIMEOUT }))
  }
  await debtorPage.getByRole('link', { name: 'Record payment' }).click()
  await onUrl(debtorPage, new RegExp(`/expenses/${expenseId}/pay`))
  await debtorPage.getByRole('checkbox').click()
  await debtorPage.getByRole('button', { name: 'Submit payment record' }).click()
  await onUrl(debtorPage, new RegExp(`/expenses/${expenseId}/paid`))
  await payerPage.goto(`${BASE}/rooms/${roomId}/expenses/${expenseId}`)
  await payerPage.getByRole('button', { name: new RegExp(`Verify received from ${debtorName}`) }).click()
  await see('Settled on the share table', payerPage.getByRole('table', { name: 'Member shares' }).getByText('Settled').first().waitFor({ state: 'visible', timeout: TIMEOUT }))
}

/** Opens the "⋯" menu on a member's row and picks an action. */
async function memberAction(page, roomId, memberName, action) {
  await page.goto(`${BASE}/rooms/${roomId}/members`)
  await page.getByRole('button', { name: `Actions for ${memberName}` }).click()
  await page.getByRole('button', { name: action, exact: true }).click()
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
  let purchaseExpenseId
  let repairId
  let waterId
  let costId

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
    waterId = id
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

  await step(9, 'purchase: Zhou records "Cleaning supplies" with 3 items totalling 104.00', async () => {
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/new?purchase=1`)
    await see('the Expense name field', zhouPage.getByLabel('Expense name *').waitFor({ state: 'visible', timeout: TIMEOUT }))
    await zhouPage.getByLabel('Expense name *').fill('Cleaning supplies')
    const items = [
      ['Dish soap', '2', '30.00'],
      ['Mop', '1', '40.50'],
      ['Trash bags', '3', '33.50'],
    ]
    for (const [i, [name, qty, amount]] of items.entries()) {
      if (i > 0) await zhouPage.getByRole('button', { name: 'Add an item' }).click()
      await zhouPage.getByLabel(`Item ${i + 1} name`).fill(name)
      await zhouPage.getByLabel(`Item ${i + 1} quantity`).fill(qty)
      await zhouPage.getByLabel(`Item ${i + 1} amount`).fill(amount)
    }
    await see('the total derived from the items (104.00)', zhouPage.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === '104.00'), null, { timeout: TIMEOUT }))
    await shot(zhouPage, '10a-purchase-form')
    await zhouPage.getByRole('button', { name: 'Request confirmation' }).click()
    await onUrl(zhouPage, /\/expenses\/\d+\/created/)
    purchaseExpenseId = Number(new URL(zhouPage.url()).pathname.match(/expenses\/(\d+)\/created/)[1])
    await zhouPage.goto(`${BASE}/rooms/${roomId}/purchases`)
    await visible(zhouPage, 'Shared purchases')
    const card = zhouPage.getByRole('article', { name: 'Cleaning supplies' })
    await see('the Cleaning supplies purchase card', card.waitFor({ state: 'visible', timeout: TIMEOUT }))
    check((await card.innerText()).includes('3 items purchased'), 'the purchase card should say "3 items purchased"')
    await shot(zhouPage, '10b-purchases')
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/${purchaseExpenseId}`)
    await see('the Purchase breakdown table', zhouPage.getByRole('table', { name: 'Purchase breakdown' }).waitFor({ state: 'visible', timeout: TIMEOUT }))
    await visible(zhouPage, 'Total paid')
    const body = await zhouPage.locator('main').innerText()
    check(/Total paid\s*¥ 104\.00/.test(body), `the breakdown should show "Total paid ¥ 104.00", got: ${body.match(/Total paid[^\n]*\n?[^\n]*/)?.[0]}`)
    await shot(zhouPage, '10c-purchase-detail')
  })

  await step(10, 'repair: report, progress, reopen, accept, link a cost, withdraw is gone', async () => {
    const repairUrl = () => new URL(linPage.url()).pathname
    // 1. Lin reports the issue with one PNG photo.
    await linPage.goto(`${BASE}/rooms/${roomId}/repairs/new`)
    await visible(linPage, 'Report a repair issue')
    await linPage.getByLabel('Issue title *').fill('Leaking balcony tap')
    await linPage.getByLabel('Location *').fill('Room 602 balcony')
    await linPage.getByLabel('Description *').fill('The tap drips all night.')
    await linPage.getByLabel('Photo files').setInputFiles(receipt)
    await see('the photo thumbnail to finish uploading', linPage.getByRole('button', { name: 'Remove photo 1' }).waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(linPage, '11a-repair-new')
    await linPage.getByRole('button', { name: 'Report an issue' }).click()
    await onUrl(linPage, /\/repairs\/\d+$/)
    repairId = Number(repairUrl().match(/repairs\/(\d+)/)[1])
    await visible(linPage, 'Leaking balcony tap')
    await shot(linPage, '11b-repair-submitted')
    // 2. Zhou records accepted, started, work done.
    await zhouPage.goto(`${BASE}/rooms/${roomId}/repairs`)
    await visible(zhouPage, 'Leaking balcony tap')
    await shot(zhouPage, '11c-repair-board')
    await zhouPage.goto(`${BASE}/rooms/${roomId}/repairs/${repairId}`)
    for (const [label, next] of [['Mark accepted', 'Mark started'], ['Mark started', 'Mark work done'], ['Mark work done', null]]) {
      await zhouPage.getByRole('button', { name: label, exact: true }).click()
      if (next) await see(`${next} after ${label}`, zhouPage.getByRole('button', { name: next, exact: true }).waitFor({ state: 'visible', timeout: TIMEOUT }))
    }
    // 3. Zhou is not the reporter: he waits and has no Accept button.
    await visible(zhouPage, 'Waiting for Lin Xiao to review')
    check((await zhouPage.getByRole('button', { name: 'Accept repair' }).count()) === 0, 'Zhou should not see an "Accept repair" button')
    // 4. Lin reopens with a reason.
    await linPage.reload()
    await linPage.getByRole('button', { name: /Reopen/ }).click()
    await linPage.getByLabel('Reason').fill('Still dripping after the fix')
    await shot(linPage, '11d-repair-reopen')
    await linPage.getByRole('button', { name: 'Reopen', exact: true }).click()
    await see('the ticket back in progress for Lin', linPage.getByText('Still dripping after the fix').first().waitFor({ state: 'visible', timeout: TIMEOUT }))
    // 5. Zhou marks the work done again.
    await zhouPage.goto(`${BASE}/rooms/${roomId}/repairs/${repairId}`)
    await zhouPage.getByRole('button', { name: 'Mark work done', exact: true }).click()
    await visible(zhouPage, 'Waiting for Lin Xiao to review')
    // 6. Lin accepts and sees the done page.
    await linPage.reload()
    await see('the Accept repair button', linPage.getByRole('button', { name: 'Accept repair' }).waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(linPage, '11e-repair-accept')
    await linPage.getByRole('button', { name: 'Accept repair' }).click()
    await onUrl(linPage, new RegExp(`/repairs/${repairId}/done`))
    await visible(linPage, 'Repair complete')
    await shot(linPage, '11f-repair-done')
    // 7. Zhou records the repair cost from the ticket.
    await zhouPage.goto(`${BASE}/rooms/${roomId}/repairs/${repairId}`)
    await zhouPage.getByRole('link', { name: 'Record repair cost' }).click()
    await onUrl(zhouPage, new RegExp(`/expenses/new\\?repairId=${repairId}`))
    await visible(zhouPage, 'Linked repair R-')
    check((await zhouPage.getByLabel('Expense name *').inputValue()) === 'Leaking balcony tap', 'the repair cost should prefill the ticket title')
    await zhouPage.getByLabel('Total amount (CNY) *').fill('80.00')
    await shot(zhouPage, '11g-repair-cost-form')
    await zhouPage.getByRole('button', { name: 'Request confirmation' }).click()
    await onUrl(zhouPage, /\/expenses\/\d+\/created/)
    costId = Number(new URL(zhouPage.url()).pathname.match(/expenses\/(\d+)\/created/)[1])
    // 8. The expense detail shows the link.
    await zhouPage.goto(`${BASE}/rooms/${roomId}/expenses/${costId}`)
    await visible(zhouPage, 'Linked repair R-')
    await shot(zhouPage, '11h-expense-linked-repair')
    // 9. The ticket shows the linked expense.
    await linPage.goto(`${BASE}/rooms/${roomId}/repairs/${repairId}`)
    await visible(linPage, 'Linked expense')
    await see('the linked expense (80.00) on the ticket', linPage.getByRole('link').filter({ hasText: '¥ 80.00' }).first().waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(linPage, '11i-repair-detail-linked')
    // 10. Withdrawing a completed ticket is not offered.
    check((await linPage.getByRole('button', { name: 'Withdraw ticket' }).count()) === 0, 'Lin should no longer be able to withdraw a completed ticket')
  })

  await step(11, 'members: leave is blocked until settled, rejoin, password reset, admin handover', async () => {
    const NEW_PASSWORD = 'newpassword456'
    // 1. Lin records "Snacks" 20.00, split equally (10.00 each); Lin is the payer.
    const snacksId = await addExpense(linPage, roomId, { title: 'Snacks', amount: '20.00' })
    // 2. Zhou tries to leave: the blockers dialog lists Snacks, and its link opens the expense.
    await zhouPage.goto(`${BASE}/rooms/${roomId}/members`)
    await zhouPage.getByRole('button', { name: 'Leave room' }).click()
    const dialog = zhouPage.getByRole('dialog')
    await see("the \"You can't leave yet\" dialog", dialog.getByText("You can't leave yet").waitFor({ state: 'visible', timeout: TIMEOUT }))
    await see('Settle these first:', dialog.getByText('Settle these first:').waitFor({ state: 'visible', timeout: TIMEOUT }))
    const snacksLink = dialog.getByRole('link', { name: /^Snacks: / })
    await see('a Snacks blocker link', snacksLink.waitFor({ state: 'visible', timeout: TIMEOUT }))
    const snacksText = (await snacksLink.innerText()).trim()
    check(snacksText === 'Snacks: ¥ 10.00 not paid yet', `the Snacks blocker should read "Snacks: ¥ 10.00 not paid yet", got "${snacksText}"`)
    check((await dialog.getByRole('link', { name: /^Water bill/ }).innerText()).includes('roommates still owe ¥ 30.00'), 'Zhou paid the Water bill, so it should list what roommates still owe (¥ 30.00)')
    check((await dialog.getByRole('link').count()) === 4, `the blockers list should have 4 rows (Snacks plus Water bill, Cleaning supplies and the repair cost, all owed by Lin), got ${await dialog.getByRole('link').count()}`)
    await shot(zhouPage, '12a-leave-blocked')
    await snacksLink.click()
    await onUrl(zhouPage, new RegExp(`/rooms/${roomId}/expenses/${snacksId}$`))
    // 3. Everything Zhou is part of gets settled: Snacks (Zhou pays Lin) and the three expenses Zhou paid for (Lin pays Zhou).
    await settleShare(zhouPage, linPage, roomId, snacksId, 'Zhou Yu', { confirmFirst: true })
    for (const id of [waterId, purchaseExpenseId, costId]) await settleShare(linPage, zhouPage, roomId, id, 'Lin Xiao')
    // 4. Zhou leaves and lands on /join.
    await zhouPage.goto(`${BASE}/rooms/${roomId}/members`)
    await zhouPage.getByRole('button', { name: 'Leave room' }).click()
    const confirmLeave = zhouPage.getByRole('dialog')
    await see('the Leave Room 602? confirmation', confirmLeave.getByText('Leave Room 602?').waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(zhouPage, '12b-leave-confirm')
    await confirmLeave.getByRole('button', { name: 'Leave room' }).click()
    await onUrl(zhouPage, /\/join/)
    await shot(zhouPage, '12c-left')
    // 5. Lin re-invites Zhou, and Zhou rejoins while signed in.
    await linPage.goto(`${BASE}/rooms/${roomId}/members`)
    await linPage.getByRole('button', { name: 'Invite a roommate' }).click()
    const code = linPage.locator('code[aria-label^="Invite code "]')
    await see('an invite code in the dialog', code.waitFor({ state: 'visible', timeout: TIMEOUT }))
    const reinvite = (await code.textContent()).trim()
    await linPage.keyboard.press('Escape')
    await zhouPage.goto(`${BASE}/join?code=${reinvite}`)
    await zhouPage.getByRole('button', { name: 'Join Room 602' }).click()
    await onUrl(zhouPage, new RegExp(`/rooms/${roomId}`))
    // 6. Lin resets Zhou's password and reads the temporary password from the dialog.
    await memberAction(linPage, roomId, 'Zhou Yu', 'Reset password')
    const resetDialog = linPage.getByRole('dialog')
    await resetDialog.getByRole('button', { name: 'Reset password' }).click()
    await see("the temporary password dialog", resetDialog.getByText('Temporary password for Zhou Yu').waitFor({ state: 'visible', timeout: TIMEOUT }))
    const tempBox = resetDialog.locator('code')
    const temporary = (await tempBox.innerText()).trim()
    check(temporary.length >= 8, `the temporary password should be at least 8 characters, got "${temporary}"`)
    await visible(linPage, "Send it to Zhou Yu in WeChat. It won't be shown again.")
    await shot(linPage, '12d-temporary-password')
    await resetDialog.getByRole('button', { name: 'Done' }).click()
    // 7. Zhou signs in with it and is sent to the forced page.
    await zhouPage.evaluate(() => localStorage.removeItem('tongshe.token'))
    await zhouPage.goto(`${BASE}/login`)
    await zhouPage.getByLabel('Account').fill(ZHOU.account)
    await zhouPage.getByLabel('Password').fill(temporary)
    await zhouPage.getByRole('button', { name: 'Sign in to your room' }).click()
    await onUrl(zhouPage, /\/change-password/)
    await see('the Set a new password heading', zhouPage.getByRole('heading', { name: 'Set a new password' }).waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(zhouPage, '12e-forced-change')
    // 8. Zhou saves a new password and lands on the overview.
    await zhouPage.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD)
    await zhouPage.getByLabel('Confirm new password').fill(NEW_PASSWORD)
    await zhouPage.getByRole('button', { name: 'Save and continue' }).click()
    await onUrl(zhouPage, new RegExp(`/rooms/${roomId}$`))
    await visible(zhouPage, "today's tasks")
    // 9. Lin makes Zhou admin, then Zhou makes Lin admin again.
    await memberAction(linPage, roomId, 'Zhou Yu', 'Make admin')
    await linPage.getByRole('dialog').getByRole('button', { name: 'Make admin' }).click()
    await see('Lin no longer seeing the member menu', linPage.getByRole('button', { name: 'Actions for Zhou Yu' }).waitFor({ state: 'detached', timeout: TIMEOUT }))
    await shot(linPage, '12f-lin-demoted')
    await memberAction(zhouPage, roomId, 'Lin Xiao', 'Make admin')
    await zhouPage.getByRole('dialog').getByRole('button', { name: 'Make admin' }).click()
    await see('Zhou no longer seeing the member menu', zhouPage.getByRole('button', { name: 'Actions for Lin Xiao' }).waitFor({ state: 'detached', timeout: TIMEOUT }))
    await linPage.goto(`${BASE}/rooms/${roomId}/members`)
    await see('Lin seeing the member menu again', linPage.getByRole('button', { name: 'Actions for Zhou Yu' }).waitFor({ state: 'visible', timeout: TIMEOUT }))
    await shot(linPage, '12g-lin-admin-again')
    // 10. Leave one balance open for the cross-check: Zhou pays "Fruit" 30.00, so Lin owes Zhou 15.00 (UNPAID counts as to pay, confirmed or not).
    await addExpense(zhouPage, roomId, { title: 'Fruit', amount: '30.00' })
  })

  await step('cross-check', 'Overview and ledger numbers agree with the summary API', async () => {
    const jwt = await linPage.evaluate(() => localStorage.getItem('tongshe.token'))
    check(jwt, "Lin's session token should be in localStorage")
    const res = await linPage.request.get(`${BASE}/api/rooms/${roomId}/expenses/summary`, { headers: { Authorization: `Bearer ${jwt}` } })
    check(res.ok(), `GET expenses/summary failed with ${res.status()}`)
    const summary = (await res.json()).data
    check(summary && summary.myToPay != null && summary.outstandingToPay != null, `unexpected summary payload ${JSON.stringify(summary)}`)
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
    const lOutstanding = moneyIn(l, /My outstanding balance\s*¥\s?([\d,]+\.\d{2})/)
    await shot(linPage, '09b-ledger')
    const plain = (m) => String(m).replace(/,/g, '')
    check(plain(oToPay) === plain(summary.myToPay), `overview To pay ${oToPay} should equal summary.myToPay ${summary.myToPay}`)
    check(plain(lOutstanding) === plain(summary.outstandingToPay), `ledger My outstanding balance ${lOutstanding} should equal summary.outstandingToPay ${summary.outstandingToPay}`)
    check(plain(oTotal) === plain(summary.totalAmount) && plain(lTotal) === plain(summary.totalAmount), `month total: overview ${oTotal}, ledger ${lTotal}, summary ${summary.totalAmount}`)
    // Lin owes only Zhou's "Fruit" share (30.00 / 2): every other expense was settled in step 11.
    check(plain(summary.myToPay) === '15.00', `expected myToPay 15.00 (Fruit), got ${summary.myToPay}`)
    check(plain(summary.outstandingToPay) === '15.00', `expected outstandingToPay 15.00 (Fruit), got ${summary.outstandingToPay}`)
    check(plain(oShare) === plain(summary.myShare), `overview My share ${oShare} should equal summary.myShare ${summary.myShare}`)
    // Absolute values: Water bill 60.00 + Cleaning supplies 104.00 + repair cost 80.00 + Snacks 20.00 + Fruit 30.00 across two members; the voided bill does not count.
    check(plain(summary.totalAmount) === '294.00', `expected a month total of 294.00 (voided expense excluded), got ${summary.totalAmount}`)
    check(plain(summary.myShare) === '147.00', `expected my share 147.00, got ${summary.myShare}`)
    console.log(`   summary API == overview == ledger: total ${oTotal}, my share ${oShare}, to pay ${oToPay}, outstanding ${lOutstanding}`)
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
