import { useEffect, useState } from 'react'
import { backend, type Box, type Card, type Memory } from '../backend'
import { Link } from '../Link'
import { RecipeText } from './RecipeText'

export function PrintBook({ boxId }: { boxId: string }) {
  const [box, setBox] = useState<Box | null>(null)
  const [cards, setCards] = useState<Card[] | null>(null)
  const [memories, setMemories] = useState<Memory[]>([])
  const [photos, setPhotos] = useState(true)

  useEffect(() => {
    backend.from('boxes').select('*').eq('id', boxId).maybeSingle().then(({ data }) => setBox(data as Box | null))
    backend.from('cards').select('*').eq('box_id', boxId).order('title').then(({ data }) => setCards((data as Card[]) ?? []))
    backend.from('memories').select('*').eq('box_id', boxId).order('created_at').then(({ data }) => setMemories((data as Memory[]) ?? []))
  }, [boxId])

  if (!box || !cards) return <p className="muted page">Gathering the cards…</p>
  return (
    <div className="print-book">
      <div className="print-toolbar no-print">
        <Link to={`/box/${boxId}`}>Back to the box</Link>
        <label className="toggle"><input type="checkbox" checked={photos} onChange={e => setPhotos(e.target.checked)} /> Include the handwritten cards</label>
        <button className="btn primary" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <section className="cover">
        <p className="eyebrow">A family cookbook</p>
        <h1>{box.name}</h1>
        {box.dedication && <p className="dedication">{box.dedication}</p>}
        <p className="muted">{cards.length} recipes</p>
      </section>
      <nav className="toc"><h2>Recipes</h2><ol>{cards.map(c => <li key={c.id}>{c.title}{c.written_by && <span className="muted">, {c.written_by}</span>}</li>)}</ol></nav>
      {cards.map(c => (
        <section key={c.id} className="recipe-page">
          {photos && c.photo && <img className="print-photo" src={c.photo} alt="" />}
          <RecipeText card={c} as="h2" />
          {memories.filter(m => m.card_id === c.id).map(m => (
            <blockquote key={m.id} className="print-memory">{m.body} <cite>{m.author_name}</cite></blockquote>
          ))}
        </section>
      ))}
    </div>
  )
}
