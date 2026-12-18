import { Link } from '../Link'
import { signOut, type SessionUser } from '../session'

export function Shell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Heirloom, home"><span className="brand-mark" aria-hidden>❦</span> Heirloom</Link>
        <div className="topbar-right">
          <span className="who" title={user.email}>{user.name || user.email}</span>
          <button className="btn ghost small" onClick={() => signOut()}>Sign out</button>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  )
}
