/** Shared Tailwind class lists, so every page draws controls the same way. */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** Irregular "hand-drawn" rounding for circled and boxed things. */
export const handRound = 'rounded-[50%_46%_52%_48%/58%_50%_54%_46%]'
export const handBox = 'rounded-[4px_8px_5px_9px/8px_4px_9px_5px]'

/** A choice on the board: dashed outline when off, circled in yellow chalk when chosen (aria-pressed). */
export const chip = cx(
  'cursor-pointer border-[1.5px] border-dashed border-chalk/25 px-3.5 py-1.5 text-[15px] font-medium leading-snug text-chalk-2 hover:text-chalk',
  'aria-pressed:border-transparent aria-pressed:text-chalk aria-pressed:ring-2 aria-pressed:ring-yellow',
  handRound,
)

/** A chalk-boxed button. */
export const btn = cx(
  'inline-flex cursor-pointer items-center gap-2 border-[1.5px] border-chalk/50 px-4 py-2 text-[15px] font-medium text-chalk transition-colors',
  'enabled:hover:border-yellow enabled:hover:bg-yellow/5 enabled:hover:text-yellow disabled:cursor-progress disabled:opacity-60',
  handBox,
)

/** A select written on a dashed line. */
export const selectLine =
  'cursor-pointer border-0 border-b-[1.5px] border-dashed border-chalk-3 bg-board px-1 py-0.5 text-[15px] font-bold text-chalk'

export const grid = {
  three: 'grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2 xl:grid-cols-3',
  two: 'grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2',
  main: 'grid grid-cols-1 gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]',
}

/** Outer page width, shared by header, main and footer. */
export const wrap = 'mx-auto w-full min-w-0 max-w-[1440px] px-[18px] md:px-10'
