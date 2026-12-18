import { useEffect, useState } from 'react'
import { backend, errText, type Card } from '../backend'
import { makeThumb } from '../image'
import { navigate } from '../router'
import { Link } from '../Link'
import { PhotoPicker } from './PhotoPicker'

type Draft = Pick<Card, 'title' | 'written_by' | 'written_when' | 'ingredients' | 'steps' | 'story' | 'photo' | 'photo_back'> & { tags: string }
const EMPTY: Draft = { title: '', written_by: '', written_when: '', ingredients: '', steps: '', story: '', photo: null, photo_back: null, tags: '' }

export function CardEditor({ boxId, cardId }: { boxId: string; cardId?: string }) {
  const [d, setD] = useState<Draft | null>(cardId ? null : EMPTY)
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [zoom, setZoom] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!cardId) return
    backend.from('cards').select('*').eq('id', cardId).maybeSingle().then(({ data, error }) => {
      if (error || !data) return setErr(error ? errText(error) : 'This card is not in your box.')
      const c = data as Card
      setD({ ...c, tags: c.tags.join(', ') })
    })
  }, [cardId])

  if (!d) return err ? <p className="error">{err}</p> : <p className="muted">Loading…</p>
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value })
  const shown = side === 'back' && d.photo_back ? d.photo_back : d.photo

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!d) return
    setSaving(true); setErr('')
    const row = {
      title: d.title.trim(), written_by: d.written_by.trim(), written_when: d.written_when.trim(),
      ingredients: d.ingredients, steps: d.steps, story: d.story,
      tags: d.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean).slice(0, 12),
      photo: d.photo, photo_back: d.photo_back, thumb: d.photo ? await makeThumb(d.photo) : null,
    }
    const res = cardId
      ? await backend.from('cards').update(row).eq('id', cardId).select('id').single()
      : await backend.from('cards').insert({ ...row, box_id: boxId }).select('id').single()
    setSaving(false)
    if (res.error) return setErr(errText(res.error))
    navigate(`/box/${boxId}/card/${res.data.id}`)
  }

  return (
    <form className="editor" onSubmit={save}>
      <p className="eyebrow"><Link to={cardId ? `/box/${boxId}/card/${cardId}` : `/box/${boxId}`}>Back</Link></p>
      <h1>{cardId ? 'Edit card' : 'Add a card'}</h1>

      <div className="editor-grid">
        <section className="editor-photo" aria-label="Card photos">
          {d.photo ? (
            <>
              <div className="side-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={side === 'front'} onClick={() => setSide('front')}>Front</button>
                <button type="button" role="tab" aria-selected={side === 'back'} onClick={() => setSide('back')} disabled={!d.photo_back}>Back</button>
                <button type="button" className="btn link small" onClick={() => setZoom(!zoom)}>{zoom ? 'Fit' : 'Zoom'}</button>
              </div>
              <div className={`reading-photo ${zoom ? 'zoomed' : ''}`}>{shown && <img src={shown} alt="The handwritten card, for reading while you type" />}</div>
            </>
          ) : <p className="muted">Add a photo of the card, then type it up beside it.</p>}
          <div className="pickers">
            <PhotoPicker label="Front" value={d.photo} onChange={v => { setD(x => x && { ...x, photo: v }); setSide('front') }} />
            <PhotoPicker label="Back" value={d.photo_back} onChange={v => setD(x => x && { ...x, photo_back: v })} />
          </div>
        </section>

        <section className="editor-fields" aria-label="Typed recipe">
          <label>Recipe name<input value={d.title} onChange={set('title')} required maxLength={120} placeholder="Apple stack cake" /></label>
          <div className="row">
            <label>Whose handwriting<input value={d.written_by} onChange={set('written_by')} maxLength={80} placeholder="Grandma Lucy" /></label>
            <label>When, roughly<input value={d.written_when} onChange={set('written_when')} maxLength={40} placeholder="about 1962" /></label>
          </div>
          <label>Ingredients <span className="muted small">one per line, as written</span>
            <textarea value={d.ingredients} onChange={set('ingredients')} rows={7} maxLength={8000} placeholder={'2 cups sorghum molasses\n1 cup lard\n…'} /></label>
          <label>Method
            <textarea value={d.steps} onChange={set('steps')} rows={7} maxLength={12000} placeholder="Keep her words. Add [brackets] for anything you had to guess." /></label>
          <label>The story behind it
            <textarea value={d.story} onChange={set('story')} rows={4} maxLength={4000} placeholder="She made seven thin layers every Christmas Eve…" /></label>
          <label>Tags <span className="muted small">comma separated</span><input value={d.tags} onChange={set('tags')} placeholder="christmas, cake" /></label>
          {err && <p className="error" role="alert">{err}</p>}
          <div className="form-actions">
            <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save card'}</button>
          </div>
        </section>
      </div>
    </form>
  )
}
