import type { Card } from '../backend'

type Text = Pick<Card, 'title' | 'written_by' | 'written_when' | 'ingredients' | 'steps' | 'story'> & { tags?: string[] }

export function RecipeText({ card, as = 'h1' }: { card: Text; as?: 'h1' | 'h2' }) {
  const H = as
  const lines = card.ingredients.split('\n').map(l => l.trim()).filter(Boolean)
  return (
    <div className="recipe-text">
      <H>{card.title}</H>
      {(card.written_by || card.written_when) && <p className="card-by">In the hand of {[card.written_by, card.written_when].filter(Boolean).join(', ')}</p>}
      {card.tags && card.tags.length > 0 && <p className="tags">{card.tags.map(t => <span key={t} className="tag">{t}</span>)}</p>}
      {lines.length > 0 && (<><h3>Ingredients</h3><ul className="ingredients">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul></>)}
      {card.steps.trim() && (<><h3>Method</h3><div className="steps">{card.steps.split(/\n{2,}|\n/).filter(s => s.trim()).map((s, i) => <p key={i}>{s}</p>)}</div></>)}
      {card.story.trim() && <aside className="story"><h3>The story</h3><p>{card.story}</p></aside>}
    </div>
  )
}
