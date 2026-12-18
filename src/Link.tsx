import { navigate } from './router'

export function Link(props: { to: string; className?: string; children: React.ReactNode; 'aria-label'?: string }) {
  return (
    <a href={props.to} className={props.className} aria-label={props['aria-label']}
      onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); navigate(props.to) }}>
      {props.children}
    </a>
  )
}
