// Card photos are prepared in the browser: rotated, downscaled, optionally "lifted" (faded ink darkened), then
// stored as a JPEG data URL under the database's size check. No upload service, no image bill.

const MAX_EDGE = 1600
const MAX_CHARS = 650_000 // the column allows 700k; keep headroom

export async function loadImage(src: string | Blob): Promise<HTMLImageElement> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    if (typeof src !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

/**
 * Darken faded ink without recolouring the paper: stretch brightness (not each colour channel) between its
 * 2nd and 99.5th percentile and darken each pixel by how far it sits below the paper; R, G and B share one factor.
 */
export function liftInk(data: Uint8ClampedArray): void {
  const lum = new Float32Array(data.length / 4)
  const hist = new Uint32Array(256)
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    lum[j] = l; hist[l | 0]++
  }
  const n = lum.length
  let acc = 0, lo = 0, hi = 255
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.02) { lo = v; break } }
  acc = 0
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * 0.005) { hi = v; break } }
  const span = Math.max(hi - lo, 1)
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    const l = lum[j]
    const t = Math.max(0, Math.min(1, (l - lo) / span))
    // paper (t near 1) keeps its brightness; ink (t near 0) drops to under half
    const k = 0.4 + 0.6 * Math.pow(t, 0.7)
    data[i] = Math.min(255, data[i] * k); data[i + 1] = Math.min(255, data[i + 1] * k); data[i + 2] = Math.min(255, data[i + 2] * k)
  }
}

export interface PrepareOptions { rotate: 0 | 90 | 180 | 270; lift: boolean }

export function prepare(img: HTMLImageElement, opts: PrepareOptions): string {
  const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale)
  const sideways = opts.rotate === 90 || opts.rotate === 270
  const canvas = document.createElement('canvas')
  canvas.width = sideways ? h : w
  canvas.height = sideways ? w : h
  const ctx = canvas.getContext('2d')!
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((opts.rotate * Math.PI) / 180)
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  if (opts.lift) {
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height)
    liftInk(px.data)
    ctx.putImageData(px, 0, 0)
  }
  return encodeUnder(canvas, MAX_CHARS)
}

function encodeUnder(canvas: HTMLCanvasElement, maxChars: number): string {
  for (const q of [0.85, 0.78, 0.7, 0.62, 0.54]) {
    const out = canvas.toDataURL('image/jpeg', q)
    if (out.length <= maxChars) return out
  }
  // Still too big: halve the size and try once more.
  const small = document.createElement('canvas')
  small.width = Math.round(canvas.width / 2)
  small.height = Math.round(canvas.height / 2)
  small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
  return small.toDataURL('image/jpeg', 0.7)
}

/** A small JPEG for the card grid (the list never downloads full photos). */
export async function makeThumb(dataUrl: string, edge = 360): Promise<string> {
  const img = await loadImage(dataUrl)
  const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.round(img.naturalWidth * scale)
  c.height = Math.round(img.naturalHeight * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return encodeUnder(c, 58_000)
}
