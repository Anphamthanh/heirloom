import { useEffect, useState } from 'react'
import { backend, CARD_LIST_COLUMNS, errText, type Box, type Card, type Member } from '../backend'
import { Link } from '../Link'
import type { SessionUser } from '../session'

type CardTile = Pick<Card, 'id' | 'box_id' | 'title' | 'written_by' | 'written_when' | 'tags' | 'thumb' | 'updated_at' | 'created_by'>

export function BoxView({ boxId, user }: { boxId: string; user: SessionUser }) {
  const [box, setBox] = useState<Box | null | undefined>(undefined)
  const [members, setMembers] = useState<Member[]>([])
  const [cards, setCards] = useState<CardTile[] | null>(null)
  const [q, setQ] = useState('')
  const [invite, setInvite] = useState<string>('')
  const [err, setErr] = useState('')

  useEffect(() => {
    backend.from('boxes').select('*').eq('id', boxId).maybeSingle().then(({ data }) => setBox(data as Box | null))
    backend.from('box_members').select('*').eq('box_id', boxId).order('joined_at').then(({ data }) => setMembers((data as Member[]) ?? []))
  }, [boxId])

  useEffect(() => {
    const t = setTimeout(async () => {
      let query = backend.from('cards').select(CARD_LIST_COLUMNS).eq('box_id', boxId)
      if (q.trim()) query = query.textSearch('search', q.trim(), { type: 'websearch', config: 'simple' })
      const { data, error } = await query.order('title')
      if (error) setErr(errText(error))
      setCards((data as CardTile[]) ?? [])
    }, q ? 250 : 0)
    return () => clearTimeout(t)
  }, [boxId, q])

  const me = members.find(m => m.user_id === user.id)
  const keeper = me?.role === 'keeper'

  async function makeInvite() {
    setErr('')
    const { data, error } = await backend.from('invites').insert({ box_id: boxId }).select('code').single()
    if (error) return setErr(errText(error))
    setInvite(data.code)
  }

  if (box === undefined) return <p className="muted">Loading…</p>
  if (box === null) return <p className="empty">This box does not exist, or you are not part of its family. <a href="/">Your boxes</a></p>

  const inviteUrl = invite ? `${location.origin}/join/${invite}` : ''
  return (
    <div className="box-view">
      <div className="box-head">
        <div>
          <p className="eyebrow"><Link to="/">Your boxes</Link></p>
          <h1>{box.name}</h1>
          {box.dedication && <p className="dedication">{box.dedication}</p>}
        </div>
        <div className="box-actions">
          <Link to={`/box/${boxId}/new`} className="btn primary">Add a card</Link>
          <Link to={`/box/${boxId}/print`} className="btn">Print the cookbook</Link>
        </div>
      </div>

      <section className="family" aria-label="Family">
        <ul className="member-chips">
          {members.map(m => (
            <li key={m.user_id} className={m.role}>{m.display_name || 'Relative'}{m.role === 'keeper' && <span className="tag">keeper</span>}</li>
          ))}
        </ul>
        {keeper && (
          <div className="invite">
            {invite ? (
              <p>Send this to a relative: <code className="code">{invite}</code> or the link{' '}
                <button className="btn link" onClick={() => navigator.clipboard.writeText(inviteUrl)}>copy link</button>
                <span className="muted small"> (works for 14 days)</span></p>
            ) : <button className="btn small" onClick={makeInvite}>Invite a relative</button>}
          </div>
        )}
      </section>

      <div className="search">
        <label className="sr-only" htmlFor="q">Search the cards</label>
        <input id="q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search: molasses, Christmas, Aunt June…" />
      </div>
      {err && <p className="error" role="alert">{err}</p>}

      {cards === null ? <p className="muted">Loading cards…</p> : cards.length === 0 ? (
        q ? <p className="empty">No card mentions “{q}”.</p> :
          <div className="empty big">
            <p>The box is empty. Start with the card everyone asks about.</p>
            <Link to={`/box/${boxId}/new`} className="btn primary">Add the first card</Link>
          </div>
      ) : (
        <ul className="card-grid">
          {cards.map((c, i) => (
            <li key={c.id} style={{ ['--tilt' as string]: `${((i * 37) % 7) - 3}deg` }}>
              <Link to={`/box/${boxId}/card/${c.id}`} className="card-tile">
                {c.thumb ? <img src={c.thumb} alt="" loading="lazy" /> : <div className="no-photo" aria-hidden>❦</div>}
                <span className="card-title">{c.title}</span>
                {(c.written_by || c.written_when) && <span className="card-by">{[c.written_by, c.written_when].filter(Boolean).join(', ')}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
