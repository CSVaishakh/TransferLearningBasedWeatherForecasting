import { RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Loadable } from '../api'
import { btn, cx } from './classes'

export function Skeleton({ height = 120 }: { height?: number }) {
  return <div className="animate-pulse rounded bg-chalk/6 motion-reduce:animate-none" style={{ height }} aria-busy="true" aria-label="Loading" />
}

export function ErrorState({ error, retry }: { error: string; retry: () => void }) {
  const offline = /fetch|NetworkError|502|504/i.test(error)
  return (
    <div className="px-4 py-8 text-center text-salmon" role="alert">
      <div>{offline ? 'Could not reach the API. Is it running on port 8000?' : 'Something went wrong loading this.'}</div>
      <button className={cx(btn, 'mt-3')} onClick={retry}>
        <RefreshCw size={14} aria-hidden /> Retry
      </button>
      <details className="mt-2.5 text-[13px] text-chalk-3">
        <summary className="cursor-pointer">Details</summary>
        {error}
      </details>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-8 text-center text-chalk-2">{children}</div>
}

/** Render loading / error states for a Loadable, or the children once data is in. */
export function Load<T>({ q, height, children }: { q: Loadable<T>; height?: number; children: (d: T) => ReactNode }) {
  if (q.error) return <ErrorState error={q.error} retry={q.retry} />
  if (q.loading || q.data === null) return <Skeleton height={height} />
  return <>{children(q.data)}</>
}
