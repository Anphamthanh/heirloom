import { useEffect, useState } from 'react'
import { backend } from '../backend'
import { RecipeText } from './RecipeText'

interface SharedCard { title: string; written_by: string; written_when: string; ingredients: string; steps: string; story: string; photo: string | null; box_name: string }

export function Shared({ token }: { token: string }) {
  const [card, setCard] = useState<SharedCard | null | undefined>(undefined)
  useEffect(() => {
    backend.rpc('shared_card', { token }).then(({ data }) => setCard((data as SharedCard[] | null)?.[0] ?? null))
  }, [token])
  useEffect(() => { if (card) document.title = `${card.title} · Heirloom` }, [card])

  if (card === undefined) return <div className="loading">Opening the card…</div>
  if (card === null) return <main className="page"><p className="empty">This card is no longer shared. Ask whoever sent it for a new link.</p></main>
  return (
    <main className="page shared">
      <p className="eyebrow">From the recipe box “{card.box_name}”</p>
      <div className="card-view-grid">
        <div className="card-photo">{card.photo && <img src={card.photo} alt={`${card.title}, handwritten`} />}</div>
        <RecipeText card={card} />
      </div>
      <footer className="shared-foot">Saved with <a href="/">Heirloom</a>, a shared recipe box for families.</footer>
    </main>
  )
}
