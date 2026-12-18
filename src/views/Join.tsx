import { useEffect, useRef, useState } from 'react'
import { backend, errText } from '../backend'
import { navigate } from '../router'
import type { SessionUser } from '../session'

export function Join({ code, user }: { code: string; user: SessionUser }) {
  const [err, setErr] = useState('')
  const once = useRef(false)
  useEffect(() => {
    if (once.current) return
    once.current = true
    backend.rpc('join_box', { invite_code: code, display_name: user.name ?? '' }).then(({ data, error }) => {
      if (error) setErr(/not valid/i.test(error.message ?? '') ? 'That invite code is not valid or has expired. Ask for a new one.' : errText(error))
      else navigate(`/box/${data}`)
    })
  }, [code, user.name])
  return err ? <p className="error" role="alert">{err} <a href="/">Back to your boxes</a></p> : <p className="muted">Joining the box…</p>
}
