import { useEffect, useState } from 'react'
import { backend } from './backend'

export interface SessionUser { id: string; email?: string; name?: string }

let current: SessionUser | null | undefined
const listeners = new Set<(u: SessionUser | null) => void>()

export async function refreshSession(): Promise<SessionUser | null> {
  const { data } = await backend.auth.getSession()
  const u = data?.session?.user
  current = u ? { id: u.id, email: u.email ?? undefined, name: u.name ?? undefined } : null
  listeners.forEach(l => l(current ?? null))
  return current
}

/** undefined while the first session check is in flight. */
export function useSession(): SessionUser | null | undefined {
  const [user, setUser] = useState<SessionUser | null | undefined>(current)
  useEffect(() => {
    listeners.add(setUser)
    if (current === undefined) refreshSession()
    return () => { listeners.delete(setUser) }
  }, [])
  return user
}

export async function signOut() {
  await backend.auth.signOut()
  await refreshSession()
}
