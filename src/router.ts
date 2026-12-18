import { useEffect, useState } from 'react'

// Path routing with pushState; amplify.jsonc spa_fallback serves index.html for deep links.
export function navigate(to: string) {
  if (to === location.pathname) return
  history.pushState(null, '', to)
  window.dispatchEvent(new Event('popstate'))
  window.scrollTo(0, 0)
}

export function usePath(): string {
  const [path, setPath] = useState(location.pathname)
  useEffect(() => {
    const on = () => setPath(location.pathname)
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  return path
}

export type Route =
  | { name: 'home' }
  | { name: 'box'; boxId: string }
  | { name: 'print'; boxId: string }
  | { name: 'newCard'; boxId: string }
  | { name: 'card'; boxId: string; cardId: string }
  | { name: 'editCard'; boxId: string; cardId: string }
  | { name: 'shared'; token: string }
  | { name: 'join'; code: string }
  | { name: 'notFound' }

const UUID = '[0-9a-f-]{36}'
export function match(path: string): Route {
  let m: RegExpMatchArray | null
  if (path === '/' || path === '') return { name: 'home' }
  if ((m = path.match(new RegExp(`^/s/(${UUID})$`)))) return { name: 'shared', token: m[1] }
  if ((m = path.match(/^\/join\/([A-Za-z0-9]{4,12})$/))) return { name: 'join', code: m[1] }
  if ((m = path.match(new RegExp(`^/box/(${UUID})$`)))) return { name: 'box', boxId: m[1] }
  if ((m = path.match(new RegExp(`^/box/(${UUID})/print$`)))) return { name: 'print', boxId: m[1] }
  if ((m = path.match(new RegExp(`^/box/(${UUID})/new$`)))) return { name: 'newCard', boxId: m[1] }
  if ((m = path.match(new RegExp(`^/box/(${UUID})/card/(${UUID})$`)))) return { name: 'card', boxId: m[1], cardId: m[2] }
  if ((m = path.match(new RegExp(`^/box/(${UUID})/card/(${UUID})/edit$`)))) return { name: 'editCard', boxId: m[1], cardId: m[2] }
  return { name: 'notFound' }
}

