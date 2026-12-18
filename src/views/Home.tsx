import { useEffect, useState } from 'react'
import { backend, errText, type Box } from '../backend'
import { navigate } from '../router'
import { Link } from '../Link'
import type { SessionUser } from '../session'

interface BoxRow extends Box { cards: { count: number }[]; box_members: { count: number }[] }

export function Home({ user }: { user: SessionUser }) {
  const [boxes, setBoxes] = useState<BoxRow[] | null>(null)
  const [name, setName] = useState('')
  const [dedication, setDedication] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    backend.from('boxes').select('*, cards(count), box_members(count)').order('created_at')
      .then(({ data, error }) => { if (error) setErr(errText(error)); setBoxes((data as BoxRow[]) ?? []) })
  }, [])

  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    const { data, error } = await backend.from('boxes').insert({ name: name.trim(), dedication: dedication.trim() || null }).select('id').single()
    if (error) return setErr(errText(error))
    navigate(`/box/${data.id}`)
  }

  return (
    <div className="home">
      <h1>Your recipe boxes</h1>
      {err && <p className="error" role="alert">{err}</p>}
      {boxes === null ? <p className="muted">Loading…</p> : boxes.length === 0 ? (
        <p className="empty">No boxes yet. Start one for the family below, or join one with a code from a relative.</p>
      ) : (
        <ul className="box-grid">
          {boxes.map(b => (
            <li key={b.id}>
              <Link to={`/box/${b.id}`} className="box-tile">
                <span className="box-name">{b.name}</span>
                {b.dedication && <span className="box-dedication">{b.dedication}</span>}
                <span className="box-meta">{b.cards[0]?.count ?? 0} cards · {b.box_members[0]?.count ?? 1} in the family</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="two-col">
        <form className="panel" onSubmit={create}>
          <h2>Start a new box</h2>
          <label>Box name<input value={name} onChange={e => setName(e.target.value)} required maxLength={80} placeholder="Grandma Lucy's kitchen" /></label>
          <label>Dedication <span className="muted">(optional)</span>
            <textarea value={dedication} onChange={e => setDedication(e.target.value)} maxLength={280} rows={2}
              placeholder="For everyone who ever stood on a chair to stir the pot." /></label>
          <button className="btn primary">Create box</button>
          <p className="muted small">You will be its keeper, {user.name || 'and can invite relatives'}.</p>
        </form>
        <form className="panel" onSubmit={e => { e.preventDefault(); if (code.trim()) navigate(`/join/${code.trim()}`) }}>
          <h2>Join a family box</h2>
          <label>Invite code<input value={code} onChange={e => setCode(e.target.value.toUpperCase())} pattern="[A-Za-z0-9]{4,12}" required placeholder="7F3K9Q2A" /></label>
          <button className="btn">Join</button>
        </form>
      </div>
    </div>
  )
}
