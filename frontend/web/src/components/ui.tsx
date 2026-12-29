/** Blackboard building blocks: page heading, board regions, notes. */
import type { ReactNode } from 'react'
import { cx } from './classes'

/** A hand-drawn chalk stroke under a heading (inline SVG, stretches to the heading's width). */
export function ChalkStroke({ colour = '#f2d46b', className }: { colour?: string; className?: string }) {
  return (
    <svg className={cx('block h-3.5 w-full', className)} viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden focusable="false">
      <path d="M3 9 C 48 4, 96 11, 150 7 S 240 3, 297 8" fill="none" stroke={colour} strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <path d="M30 12 C 90 9, 170 12, 262 10" fill="none" stroke={colour} strokeWidth="1.6" strokeLinecap="round" opacity="0.55" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function PageHead({ title, sub, children }: { title: string; sub: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-x-8 gap-y-5 md:mb-10 *:min-w-0 *:max-w-full">
      <div>
        <h1 className="inline-block font-hand text-[34px] font-bold leading-tight text-balance md:text-[44px]">
          {title}
          <ChalkStroke className="-mt-0.5 -ml-1 w-[calc(100%+12px)]" />
        </h1>
        <p className="mt-3 max-w-[68ch] text-chalk-2">{sub}</p>
      </div>
      {children}
    </header>
  )
}

/** A region of the board: a chalk rule along the top, no box. */
export function Region({ className, children, label }: { className?: string; children: ReactNode; label?: string }) {
  return (
    <section className={cx('min-w-0 border-t-2 border-chalk/35 pt-5', className)} aria-label={label}>
      {children}
    </section>
  )
}

export function RegionHead({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-5 gap-y-3">
      <h2 className="font-hand text-[26px] font-bold leading-tight">
        <span className="border-b-2 border-chalk/40 pb-0.5">{title}</span>
        {note && <small className="ml-2 font-sans text-[15px] font-normal text-chalk-3">{note}</small>}
      </h2>
      {children}
    </div>
  )
}

export function Takeaway({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('mb-[18px] max-w-[82ch] text-chalk-2', className)}>{children}</p>
}
