// Screenshots of the seeded demo box (run demo/seed.mjs first). Output: test/shots/demo-*.png (gitignored).
import { chromium } from 'playwright-core'
const BASE = process.env.BASE_URL || 'http://localhost:5173'
const SHOTS = new URL('./shots/', import.meta.url).pathname
const b = await chromium.launch({ channel: 'chrome', headless: true })
const p = await b.newPage({ viewport: { width: 1280, height: 900 } })
await p.goto(BASE)
await p.getByLabel('Email').fill(process.env.DEMO_KEEPER_EMAIL || 'nora@example.test')
await p.getByLabel('Password').fill(process.env.DEMO_PASSWORD || 'demo-recipe-box-2027')
await p.getByRole('button', { name: /^sign in$/i }).click()
await p.getByRole('heading', { name: 'Your recipe boxes' }).waitFor()
await p.screenshot({ path: SHOTS + 'demo-home.png' })
await p.getByRole('link', { name: /Michigan/ }).first().click()
await p.waitForTimeout(1500)
await p.screenshot({ path: SHOTS + 'demo-box.png', fullPage: true })
await p.getByRole('link', { name: /Pound Cake/ }).first().click()
await p.waitForTimeout(1500)
await p.screenshot({ path: SHOTS + 'demo-card.png', fullPage: true })
await b.close()
console.log('shots in', SHOTS)
