// End-to-end, in a real browser, against `aws amplifygen3 local run` (dev server on 5173 by default).
// Keeper signs up, makes a box, adds a photographed card, invites; a cousin joins, corrects, adds a memory;
// the keeper shares the card; a signed-out visitor opens the link; the print view lists the card.
// Run: node test/e2e.mjs [baseUrl]. Screenshots land in test/shots/.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const BASE = process.argv[2] || 'http://localhost:5173'
const SHOTS = new URL('./shots/', import.meta.url).pathname
mkdirSync(SHOTS, { recursive: true })
const run = Date.now().toString(36)
const keeperEmail = `keeper-${run}@example.test`, cousinEmail = `cousin-${run}@example.test`
const PW = 'correct-horse-battery-9'

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const shot = (p, n) => p.screenshot({ path: SHOTS + n + '.png', fullPage: true })

async function signUp(ctx, name, email) {
  const p = await ctx.newPage()
  p.on('pageerror', e => { throw e })
  await p.goto(BASE)
  await p.getByRole('button', { name: /create an account/i }).click()
  await p.getByLabel('Your name').fill(name)
  await p.getByLabel('Email').fill(email)
  await p.getByLabel('Password').fill(PW)
  await p.getByRole('button', { name: 'Create account' }).click()
  await p.getByRole('heading', { name: 'Your recipe boxes' }).waitFor()
  return p
}

// A synthetic handwritten card, drawn in the page with the Caveat font, as a PNG file buffer.
async function fakeCardPng(p) {
  const b64 = await p.evaluate(async () => {
    await document.fonts.load('48px Caveat')
    const c = document.createElement('canvas'); c.width = 1200; c.height = 800
    const g = c.getContext('2d')
    g.fillStyle = '#f3e6c8'; g.fillRect(0, 0, 1200, 800)
    g.strokeStyle = '#9db7d6'; g.lineWidth = 2
    for (let y = 170; y < 800; y += 62) { g.beginPath(); g.moveTo(40, y); g.lineTo(1160, y); g.stroke() }
    g.strokeStyle = '#d98b8b'; g.beginPath(); g.moveTo(0, 120); g.lineTo(1200, 120); g.stroke()
    g.fillStyle = 'rgba(70,60,90,.55)'; g.font = '64px Caveat'; g.fillText('Apple Stack Cake', 60, 95)
    g.font = '46px Caveat'
    const lines = ['2 c. sorghum molasses', '1 c. lard', '3 eggs, 5 c. flour', 'dried apples, cooked down w/ cinnamon', 'bake 7 thin layers, stack w/ apples', 'let stand 2 days. Lucy']
    lines.forEach((l, i) => g.fillText(l, 70, 160 + i * 62))
    return c.toDataURL('image/png').split(',')[1]
  })
  return { name: 'card.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }
}

try {
  const kctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const k = await signUp(kctx, 'Mara', keeperEmail)
  await shot(k, '01-home-empty')
  await k.getByLabel('Box name').fill("Grandma Lucy's kitchen")
  await k.getByLabel(/Dedication/).fill('For everyone who ever stood on a chair to stir the pot.')
  await k.getByRole('button', { name: 'Create box' }).click()
  await k.getByRole('heading', { name: "Grandma Lucy's kitchen" }).waitFor()
  const boxUrl = k.url()

  await k.getByRole('link', { name: 'Add the first card' }).click()
  await k.locator('input[type=file]').first().setInputFiles(await fakeCardPng(k))
  await k.locator('.reading-photo img').waitFor()
  await k.getByLabel('Recipe name').fill('Apple stack cake')
  await k.getByLabel('Whose handwriting').fill('Grandma Lucy')
  await k.getByLabel('When, roughly').fill('about 1962')
  await k.getByLabel(/Ingredients/).fill('2 cups sorghum\n1 cup lard\n3 eggs\n5 cups flour\nDried apples, cooked down with cinnamon')
  await k.getByLabel('Method').fill('Bake seven thin layers. Stack with the apples between. Let it stand two days.')
  await k.getByLabel('The story behind it').fill('She made it every Christmas Eve and hid it in the pie safe until Sunday.')
  await k.getByLabel(/Tags/).fill('christmas, cake')
  await shot(k, '02-editor')
  await k.getByRole('button', { name: 'Save card' }).click()
  await k.getByRole('heading', { name: 'Apple stack cake' }).waitFor()
  await shot(k, '03-card')
  const cardUrl = k.url()

  await k.goto(boxUrl)
  await k.locator('.card-tile img').waitFor()
  await k.getByRole('button', { name: 'Invite a relative' }).click()
  const code = (await k.locator('code.code').innerText()).trim()
  assert.match(code, /^[0-9A-F]{8}$/)
  await shot(k, '04-box')

  // The cousin joins through the invite link and corrects the card.
  const cctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })
  const c = await signUp(cctx, 'Ray', cousinEmail)
  await c.goto(`${BASE}/join/${code}`)
  await c.getByRole('heading', { name: "Grandma Lucy's kitchen" }).waitFor()
  await c.getByRole('link', { name: /Apple stack cake/ }).click()
  await c.getByRole('link', { name: 'Edit or correct' }).click()
  await c.getByLabel(/Ingredients/).fill('2 cups sorghum molasses\n1 cup lard\n3 eggs\n5 cups flour\nDried apples, cooked down with cinnamon')
  await c.getByRole('button', { name: 'Save card' }).click()
  await c.getByText('2 cups sorghum molasses').waitFor()
  await c.getByLabel('Add a memory').fill('Seven layers, never six. She said six was for company.')
  await c.getByRole('button', { name: 'Add memory' }).click()
  await c.getByText('Seven layers, never six.', { exact: false }).waitFor()
  assert.equal(await c.getByRole('button', { name: 'Remove', exact: true }).count(), 0, 'a relative cannot remove the keeper card')
  await shot(c, '05-cousin-mobile')

  // Search finds the card by a word in the story.
  await k.getByLabel('Search the cards').fill('christmas')
  await k.locator('.card-tile', { hasText: 'Apple stack cake' }).waitFor()
  await k.getByLabel('Search the cards').fill('zucchini')
  await k.getByText('No card mentions').waitFor()

  // Share one card; a signed-out visitor sees it and nothing else.
  await k.goto(cardUrl)
  await k.getByRole('button', { name: 'Share this card' }).click()
  const shareUrl = (await k.locator('.share-box code').innerText()).trim()
  const vctx = await browser.newContext()
  const v = await vctx.newPage()
  await v.goto(shareUrl.replace(/^https?:\/\/[^/]+/, BASE))
  await v.getByRole('heading', { name: 'Apple stack cake' }).waitFor()
  await v.getByText('sorghum molasses').waitFor()
  await shot(v, '06-shared')
  await v.goto(boxUrl)
  await v.getByRole('heading', { name: 'Open your box' }).waitFor()
  await k.getByRole('button', { name: 'Stop sharing' }).click()
  await k.getByRole('button', { name: 'Share this card' }).waitFor()
  await v.goto(shareUrl.replace(/^https?:\/\/[^/]+/, BASE))
  await v.getByText('no longer shared').waitFor()

  await k.goto(boxUrl + '/print')
  await k.getByRole('heading', { name: 'Recipes' }).waitFor()
  await k.getByText('Seven layers, never six.', { exact: false }).waitFor()
  await shot(k, '07-print')
  console.log('E2E PASS')
} finally {
  await browser.close()
  for (const e of [keeperEmail, cousinEmail]) {
    try { execFileSync('aws', ['amplifygen3', 'local', 'backend', 'user', 'delete', '--email', e, '--yes'], { stdio: 'ignore' }) } catch {}
  }
}
