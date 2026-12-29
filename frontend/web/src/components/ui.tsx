/** Shared blackboard building blocks. Pages compose these instead of repeating long class lists. */
import type { ReactNode } from 'react'
import { cx } from './classes'

export function PageHead({ title, sub, children }: { title: string; sub: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-start justify-between gap-x-8 gap-y-5 md:mb-9 [&>*]:min-w-0 [&>*]:max-w-full">
      <div>
        <h1 className="chalk-underline inline-block pb-3 text-[34px] leading-tight md:text-[44px]">{title}</h1>
        <p className="mt-3 max-w-[68ch] text-chalk-2">{sub}</p>
      </div>
      {children}
    </header>
  )
}

/** A region of the board: a chalk rule along the top, no box. */
export function Region({ className, children, label }: { className?: string; children: ReactNode; label?: string }) {
  return (
    <section className={cx('chalk-rule min-w-0 pt-[22px]', className)} aria-label={label}>
      {children}
    </section>
  )
}

export function RegionHead({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-3">
      <h2 className="text-[26px] leading-tight">
        <span className="chalk-mark">{title}</span>
        {note && <small className="ml-1.5 font-sans text-[15px] font-normal text-chalk-3">{note}</small>}
      </h2>
      {children}
    </div>
  )
}

export function Takeaway({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('mb-[18px] max-w-[82ch] text-chalk-2', className)}>{children}</p>
}
