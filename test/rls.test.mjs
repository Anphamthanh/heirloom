// Row level security, tested as real users through the Data API (SQL bypasses RLS and proves nothing).
// Needs the local stack: `aws amplifygen3 local run`. Run: `node --test test/rls.test.mjs`.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createClient } from '@aws-amplifygen3/backend-client-js'

const local = JSON.parse(readFileSync(new URL('../amplify.local.json', import.meta.url)))
const URL_ = process.env.AMPLIFY_BACKEND_URL || local.local.endpoint
const KEY = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || 'hpk_v1.local'
const run = Date.now().toString(36)
const emails = []

async function user(tag) {
  const c = createClient(URL_, KEY, { auth: { persistSession: false } })
  const email = `rls-${tag}-${run}@example.test`
  emails.push(email)
  const up = await c.auth.signUp.email({ email, password: 'correct-horse-battery-9', name: `Test ${tag}` })
  assert.equal(up.error ?? null, null, `sign up ${tag}: ${JSON.stringify(up.error)}`)
  const s = await c.auth.signIn.email({ email, password: 'correct-horse-battery-9' })
  assert.equal(s.error ?? null, null, `sign in ${tag}: ${JSON.stringify(s.error)}`)
  return c
}

after(() => {
  for (const e of emails) {
    try { execFileSync('aws', ['amplifygen3', 'local', 'backend', 'user', 'delete', '--email', e, '--yes'], { stdio: 'ignore' }) } catch {}
  }
})

test('a box, its cards and memories are visible only to its members', async () => {
  const keeper = await user('keeper')
  const cousin = await user('cousin')
  const stranger = await user('stranger')
  const anon = createClient(URL_, KEY, { auth: { persistSession: false } })

  const { data: box, error: be } = await keeper.from('boxes').insert({ name: 'Lucy kitchen' }).select().single()
  assert.equal(be, null)
  const { data: members } = await keeper.from('box_members').select('role')
  assert.deepEqual(members.map(m => m.role), ['keeper'], 'creator becomes keeper')

  const { data: card, error: ce } = await keeper.from('cards')
    .insert({ box_id: box.id, title: 'Apple stack cake', written_by: 'Grandma Lucy', ingredients: '2 cups sorghum' })
    .select('id, title').single()
  assert.equal(ce, null)

  // Before joining, the cousin and the stranger see nothing.
  for (const c of [cousin, stranger]) {
    assert.deepEqual((await c.from('cards').select('id')).data, [])
    assert.deepEqual((await c.from('boxes').select('id')).data, [])
  }
  // A non-member can't write a card into the box.
  const intrude = await stranger.from('cards').insert({ box_id: box.id, title: 'spam' })
  assert.ok(intrude.error, 'stranger insert must fail')

  // Only a keeper can mint invites; the cousin joins with the code.
  const { data: inv, error: ie } = await keeper.from('invites').insert({ box_id: box.id }).select('code').single()
  assert.equal(ie, null)
  assert.ok((await stranger.from('invites').insert({ box_id: box.id })).error, 'non-keeper cannot invite')
  assert.deepEqual((await stranger.from('invites').select('code')).data, [], 'codes are not readable')
  const bad = await cousin.rpc('join_box', { invite_code: 'NOTACODE', display_name: 'Cousin Ray' })
  assert.ok(bad.error, 'a wrong code fails')
  const joined = await cousin.rpc('join_box', { invite_code: inv.code.toLowerCase(), display_name: 'Cousin Ray' })
  assert.equal(joined.error, null)
  assert.equal(joined.data, box.id)

  // Now the cousin reads, corrects the card, and adds a memory; the stranger still sees nothing.
  assert.equal((await cousin.from('cards').select('title')).data[0].title, 'Apple stack cake')
  const fix = await cousin.from('cards').update({ ingredients: '2 cups sorghum molasses' }).eq('id', card.id).select('ingredients')
  assert.equal(fix.data[0].ingredients, '2 cups sorghum molasses')
  const mem = await cousin.from('memories').insert({ card_id: card.id, box_id: box.id, body: 'Seven thin layers, never six.' }).select('id')
  assert.equal(mem.error, null)
  assert.deepEqual((await stranger.from('memories').select('id')).data, [])
  assert.deepEqual((await stranger.from('box_members').select('user_id')).data, [])

  // A relative cannot delete the keeper's card or rename the box; the keeper can do both.
  assert.deepEqual((await cousin.from('cards').delete().eq('id', card.id).select('id')).data, [])
  assert.deepEqual((await cousin.from('boxes').update({ name: 'mine now' }).eq('id', box.id).select('id')).data, [])

  // Signed out: no table access at all; a shared card is readable only through its token.
  assert.ok((await anon.from('cards').select('id')).error, 'anon has no grant on cards')
  assert.deepEqual((await anon.rpc('shared_card', { token: crypto.randomUUID() })).data, [])
  const token = crypto.randomUUID()
  await keeper.from('cards').update({ share_token: token }).eq('id', card.id)
  const shared = await anon.rpc('shared_card', { token })
  assert.equal(shared.data[0].title, 'Apple stack cake')
  assert.equal(shared.data[0].box_name, 'Lucy kitchen')
  assert.ok(!('created_by' in shared.data[0]), 'shared view hides owner ids')

  // Cleanup by key.
  const del = await keeper.from('boxes').delete().eq('id', box.id).select('id')
  assert.equal(del.data.length, 1)
})
