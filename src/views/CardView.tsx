import { useEffect, useState } from 'react'
import { backend, errText, type Card, type Member, type Memory } from '../backend'
import { navigate } from '../router'
import { Link } from '../Link'
import type { SessionUser } from '../session'
import { RecipeText } from './RecipeText'

export function CardView({ boxId, cardId, user }: { boxId: string; cardId: string; user: SessionUser }) {
  const [card, setCard] = useState<Card | null | undefined>(undefined)
  const [memories, setMemories] = useState<Memory[]>([])
  const [me, setMe] = useState<Member | null>(null)
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    backend.from('cards').select('*').eq('id', cardId).maybeSingle().then(({ data }) => setCard(data as Card | null))
    backend.from('memories').select('*').eq('card_id', cardId).order('created_at').then(({ data }) => setMemories((data as Memory[]) ?? []))
    backend.from('box_members').select('*').eq('box_id', boxId).eq('user_id', user.id).maybeSingle().then(({ data }) => setMe(data as Member | null))
  }, [boxId, cardId, user.id])

  if (card === undefined) return <p className="muted">Loading…</p>
  if (card === null) return <p className="empty">This card is not in your box. <Link to={`/box/${boxId}`}>Back to the box</Link></p>

  const shareUrl = card.share_token ? `${location.origin}/s/${card.share_token}` : ''
  const canDelete = card.created_by === user.id || me?.role === 'keeper'

  async function addMemory(e: React.FormEvent) {
    e.preventDefault(); setErr('')
    const { data, error } = await backend.from('memories')
      .insert({ card_id: cardId, box_id: boxId, body: note.trim(), author_name: me?.display_name || user.name || '' }).select('*').single()
    if (error) return setErr(errText(error))
    setMemories([...memories, data as Memory]); setNote('')
  }
  async function removeMemory(id: number) {
    const { data } = await backend.from('memories').delete().eq('id', id).select('id')
    if (data?.length) setMemories(memories.filter(m => m.id !== id))
  }
  async function toggleShare() {
    const token = card!.share_token ? null : crypto.randomUUID()
    const { data, error } = await backend.from('cards').update({ share_token: token }).eq('id', cardId).select('*').single()
    if (error) return setErr(errText(error))
    setCard(data as Card); setCopied(false)
  }
  async function remove() {
    if (!confirm(`Remove “${card!.title}” from the box? Its memories go with it.`)) return
    const { data, error } = await backend.from('cards').delete().eq('id', cardId).select('id')
    if (error || !data?.length) return setErr(error ? errText(error) : 'Only the person who added this card or a keeper can remove it.')
    navigate(`/box/${boxId}`)
  }

  const shown = side === 'back' && card.photo_back ? card.photo_back : card.photo
  return (
    <article className="card-view">
      <p className="eyebrow"><Link to={`/box/${boxId}`}>Back to the box</Link></p>
      <div className="card-view-grid">
        <div className="card-photo">
          {shown ? <img src={shown} alt={`${card.title}, handwritten${card.written_by ? ` by ${card.written_by}` : ''}`} /> : <div className="no-photo big" aria-hidden>❦</div>}
          {card.photo_back && (
            <div className="side-tabs" role="tablist">
              <button role="tab" aria-selected={side === 'front'} onClick={() => setSide('front')}>Front</button>
              <button role="tab" aria-selected={side === 'back'} onClick={() => setSide('back')}>Back</button>
            </div>
          )}
        </div>
        <div>
          <RecipeText card={card} />
          <div className="card-actions">
            <Link to={`/box/${boxId}/card/${cardId}/edit`} className="btn">Edit or correct</Link>
            <button className="btn" onClick={toggleShare}>{card.share_token ? 'Stop sharing' : 'Share this card'}</button>
            {canDelete && <button className="btn ghost danger" onClick={remove}>Remove</button>}
          </div>
          {shareUrl && (
            <p className="share-box">Anyone with this link can see this one card (not the rest of the box):<br />
              <code>{shareUrl}</code>{' '}
              <button className="btn link small" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button></p>
          )}
          {err && <p className="error" role="alert">{err}</p>}
        </div>
      </div>

      <section className="memories" aria-labelledby="mem-h">
        <h2 id="mem-h">What the family remembers</h2>
        {memories.length === 0 && <p className="muted">Nothing yet. Who made this last? What did it smell like?</p>}
        <ul>
          {memories.map(m => (
            <li key={m.id}>
              <blockquote>{m.body}</blockquote>
              <p className="mem-by">{m.author_name || 'A relative'} · {new Date(m.created_at).toLocaleDateString()}
                {(m.created_by === user.id || me?.role === 'keeper') && <button className="btn link small" onClick={() => removeMemory(m.id)}>remove</button>}</p>
            </li>
          ))}
        </ul>
        <form onSubmit={addMemory} className="mem-form">
          <label className="sr-only" htmlFor="mem">Add a memory</label>
          <textarea id="mem" value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={2000} required placeholder="She always used the blue bowl…" />
          <button className="btn primary">Add memory</button>
        </form>
      </section>
    </article>
  )
}
