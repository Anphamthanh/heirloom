import { useEffect, useState } from 'react'
import { loadImage, prepare } from '../image'

type Rot = 0 | 90 | 180 | 270

/** Pick or photograph one side of a card; rotate it and lift faded ink before it is kept. */
export function PhotoPicker({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [rotate, setRotate] = useState<Rot>(0)
  const [lift, setLift] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!img) return
    setBusy(true)
    // let the spinner paint before the pixel work
    const t = setTimeout(() => { onChange(prepare(img, { rotate, lift })); setBusy(false) }, 20)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, rotate, lift])

  async function pick(f: File | undefined) {
    if (!f) return
    setRotate(0)
    setImg(await loadImage(f))
  }

  return (
    <div className="photo-picker">
      <div className="photo-frame" aria-busy={busy}>
        {value ? <img src={value} alt={`${label} of the card`} /> : <span className="placeholder">{label}</span>}
      </div>
      <div className="photo-controls">
        <label className="btn small">
          {value ? 'Retake' : `Add ${label.toLowerCase()}`}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={e => pick(e.target.files?.[0])} />
        </label>
        {img && (
          <>
            <button type="button" className="btn small" onClick={() => setRotate(((rotate + 90) % 360) as Rot)} aria-label="Rotate a quarter turn">⟳ Rotate</button>
            <label className="toggle"><input type="checkbox" checked={lift} onChange={e => setLift(e.target.checked)} /> Lift faded ink</label>
          </>
        )}
        {value && <button type="button" className="btn link small" onClick={() => { setImg(null); onChange(null) }}>Remove</button>}
      </div>
    </div>
  )
}
