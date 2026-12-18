// Seeds the demo box from demo/cards.json through the Data API, as real users (so RLS applies, same as the app).
// Local:  node demo/seed.mjs            (uses amplify.local.json and the local publishable key)
// Hosted: AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... DEMO_PASSWORD=... \
//         DEMO_KEEPER_EMAIL=... DEMO_COUSIN_EMAIL=... node demo/seed.mjs
// Re-running creates a second box; delete the demo users first for a clean slate.
import { readFileSync, existsSync } from 'node:fs'
import { createClient } from '@aws-amplifygen3/backend-client-js'

const here = (p) => new URL(p, import.meta.url)
const localFile = here('../amplify.local.json')
const local = existsSync(localFile) ? JSON.parse(readFileSync(localFile)).local : null
const URL_ = process.env.AMPLIFY_BACKEND_URL || local?.endpoint
const KEY = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || 'hpk_v1.local'
const hosted = Boolean(process.env.AMPLIFY_BACKEND_URL)
const PASSWORD = process.env.DEMO_PASSWORD || (hosted ? null : 'demo-recipe-box-2027')
if (!URL_ || !PASSWORD) throw new Error('Set AMPLIFY_BACKEND_URL, AMPLIFY_BACKEND_PUBLISHABLE_KEY and DEMO_PASSWORD for a hosted seed.')

const people = {
  keeper: { email: process.env.DEMO_KEEPER_EMAIL || 'nora@example.test', name: 'Nora' },
  cousin: { email: process.env.DEMO_COUSIN_EMAIL || 'ben@example.test', name: 'Ben' },
}
const data = JSON.parse(readFileSync(here('./cards.json')))
const jpeg = (name, thumb = false) => {
  const f = here(`./cards/${thumb ? 'thumbs/' : ''}${name}.jpg`)
  return 'data:image/jpeg;base64,' + readFileSync(f).toString('base64')
}
const must = (r, what) => { if (r.error) throw new Error(`${what}: ${JSON.stringify(r.error)}`); return r.data }

async function login({ email, name }) {
  const c = createClient(URL_, KEY, { auth: { persistSession: false } })
  const s = await c.auth.signIn.email({ email, password: PASSWORD })
  if (s.error) must(await c.auth.signUp.email({ email, password: PASSWORD, name }), `sign up ${email}`)
  if (s.error) must(await c.auth.signIn.email({ email, password: PASSWORD }), `sign in ${email}`)
  return c
}

const keeper = await login(people.keeper)
const cousin = await login(people.cousin)

const box = must(await keeper.from('boxes').insert(data.box).select('id').single(), 'create box')
const invite = must(await keeper.from('invites').insert({ box_id: box.id }).select('code').single(), 'invite')
must(await cousin.rpc('join_box', { invite_code: invite.code, display_name: people.cousin.name }), 'join')

const as = { keeper, cousin }
for (const c of data.cards) {
  const row = {
    box_id: box.id, title: c.title, written_by: c.written_by, written_when: c.written_when, tags: c.tags,
    ingredients: c.ingredients, steps: c.steps, story: c.story,
    photo: jpeg(c.file), photo_back: c.back ? jpeg(c.back) : null, thumb: jpeg(c.file, true),
  }
  const card = must(await keeper.from('cards').insert(row).select('id').single(), `card ${c.title}`)
  for (const m of c.memories) {
    must(await as[m.as].from('memories').insert({ card_id: card.id, box_id: box.id, body: m.body, author_name: people[m.as].name }), `memory on ${c.title}`)
  }
  console.log('seeded', c.title)
}
console.log(`box ${box.id}; sign in as ${people.keeper.email} to see it`)
