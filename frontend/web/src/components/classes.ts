/** Shared blackboard class lists (Tailwind). */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/** A choice written on the board: dashed when off, circled in yellow chalk when chosen (aria-pressed). */
export const chip =
  'relative cursor-pointer rounded-full border-[1.5px] border-dashed border-rule-faint px-3.5 py-1.5 text-[15px] font-medium leading-snug text-chalk-2 ' +
  'hover:text-chalk aria-pressed:border-transparent aria-pressed:text-chalk aria-pressed:chalk-ring [&_svg]:inline [&_svg]:align-[-2px]'

/** A chalk-boxed button. */
export const btn =
  'chalk-outline inline-flex cursor-pointer items-center gap-2 px-4 py-2 text-[15px] font-medium text-chalk transition-colors duration-150 ease-chalk ' +
  'enabled:hover:bg-yellow/6 enabled:hover:text-yellow enabled:hover:[--chalk-c:var(--color-yellow)] disabled:cursor-progress disabled:opacity-60'

/** A select written on a dashed line. */
export const selectInline =
  'cursor-pointer border-0 border-b-[1.5px] border-dashed border-chalk-3 bg-transparent px-1 py-0.5 text-[15px] font-bold text-chalk'

export const grid = {
  three: 'grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2 xl:grid-cols-3',
  two: 'grid grid-cols-1 gap-x-12 gap-y-10 md:grid-cols-2',
  main: 'grid grid-cols-1 gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]',
}
