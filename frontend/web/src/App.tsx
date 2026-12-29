import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { BarChart3, ClipboardCheck, Cloud, Info, LineChart } from 'lucide-react'
import { fmtDate, todayIST } from './api'
import Forecast from './pages/Forecast'
import History from './pages/History'
import Results from './pages/Results'
import Review from './pages/Review'
import About from './pages/About'

const NAV = [
  { to: '/forecast', label: 'Forecast', icon: Cloud },
  { to: '/history', label: 'History', icon: BarChart3 },
  { to: '/results', label: 'Results', icon: LineChart },
  { to: '/about', label: 'About', icon: Info },
]

const wrap = 'mx-auto w-full min-w-0 max-w-[1440px] px-[18px] md:px-10'
const navClass = ({ isActive }: { isActive: boolean }) =>
  'relative inline-flex items-center gap-2 whitespace-nowrap px-3 py-1 font-hand text-lg leading-tight no-underline md:px-3.5 md:text-xl [&_svg]:opacity-80 ' +
  (isActive ? 'text-chalk chalk-ring' : 'text-chalk-2 hover:text-chalk')

const HATCHES = ['rain', 'm-123', 'm-13', 'm-scratch', 'm-123c', 'm-scratchc', 'm-clim', 'm-xgb', 'm-persist']

/** Shared SVG definitions: chalk-hatched bar fills (fill="url(#hatch-rain)" etc.). */
function ChalkDefs() {
  return (
    <svg className="absolute size-0 overflow-hidden" aria-hidden focusable="false">
      {/* chalk hatching for bar fills: fill="url(#hatch-rain)" etc. */}
      {HATCHES.map((h) => (
        <pattern key={h} id={`hatch-${h}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-55)">
          <rect width="6" height="6" fill={`var(--color-${h})`} fillOpacity="0.16" />
          <line x1="1" y1="0" x2="1" y2="6" stroke={`var(--color-${h})`} strokeWidth="2.2" strokeOpacity="0.9" />
        </pattern>
      ))}
    </svg>
  )
}

/** The wooden chalk tray along the foot of the board: grained wood, a front lip, chalk dust on the ledge.
 *  Drawn as a background image (in styles.css, .tray) so the browser renders it once and caches it. */
function Tray() {
  return <div className="tray absolute inset-0" aria-hidden />
}

/** Four sticks of chalk lying in the tray, worn at one end. */
function Sticks() {
  const sticks = [
    { x: 0, w: 56, c: 'var(--color-chalk)' },
    { x: 66, w: 38, c: 'var(--color-yellow)' },
    { x: 114, w: 48, c: 'var(--color-pink)' },
    { x: 172, w: 30, c: 'var(--color-blue)' },
  ]
  return (
    <svg className="ml-auto hidden h-[14px] w-[206px] md:block" viewBox="0 0 206 14" aria-hidden focusable="false">
      {sticks.map((k) => (
        <g key={k.x} transform={`translate(${k.x} 3)`}>
          <rect width={k.w} height="9" rx="3.5" fill={k.c} />
          <rect y="6" width={k.w} height="3" rx="1.5" fill="#000" opacity="0.2" />
          <ellipse cx={k.w - 2.5} cy="4.5" rx="2.6" ry="4" fill="#fff" opacity="0.35" />
          <rect x="2" y="1.5" width={k.w - 8} height="1.4" rx="0.7" fill="#fff" opacity="0.25" />
        </g>
      ))}
    </svg>
  )
}

export default function App() {
  const today = todayIST()
  return (
    <div className="board grid min-h-screen grid-rows-[auto_1fr_auto]">
      <ChalkDefs />
      <header className={wrap + ' pt-4 md:pt-[22px]'}>
        <div className="chalk-base flex flex-wrap items-end gap-x-9 gap-y-2.5 pb-3.5 lg:flex-nowrap">
          <NavLink to="/forecast" className="grid flex-none leading-none text-chalk no-underline" aria-label="SJCET Weather Forecasting, home">
            <span className="font-hand text-[26px] font-bold md:text-[30px]">SJCET</span>
            <span className="mt-1 font-hand text-[17px] text-chalk-2">Weather Forecasting</span>
          </NavLink>
          <nav className="order-3 -mx-1 flex min-w-0 flex-[1_0_100%] flex-wrap items-center gap-x-1 gap-y-2 px-1 pt-1.5 pb-0.5 lg:order-none lg:flex-1 lg:flex-nowrap lg:p-0" aria-label="Main">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={navClass}>
                <Icon size={17} strokeWidth={1.8} aria-hidden /> {label}
              </NavLink>
            ))}
            <span className="chalk-tick mr-2.5 ml-2 whitespace-nowrap pl-3.5 text-sm text-chalk-3 md:ml-[18px] md:pl-5">Team tools</span>
            <NavLink to="/review" className={navClass}>
              <ClipboardCheck size={17} strokeWidth={1.8} aria-hidden /> Review Tool
            </NavLink>
          </nav>
          <time className="ml-auto flex-none whitespace-nowrap font-hand text-lg text-chalk-2" dateTime={today}>
            <span className="mr-1.5 hidden text-chalk-3 xl:inline">Today</span>
            {fmtDate(today, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          </time>
        </div>
      </header>
      <main className={wrap + ' pt-[26px] pb-11 md:pt-[34px] md:pb-16'}>
        <Routes>
          <Route path="/" element={<Navigate to="/forecast" replace />} />
          <Route path="/forecast" element={<Forecast />} />
          <Route path="/history" element={<History />} />
          <Route path="/results" element={<Results />} />
          <Route path="/review" element={<Review />} />
          <Route path="/about" element={<About />} />
          <Route path="*" element={<Navigate to="/forecast" replace />} />
        </Routes>
      </main>
      <footer className="relative mt-6 overflow-hidden pt-[18px] pb-3.5 text-sm text-wood-text">
        <Tray />
        <div className={wrap + ' relative flex flex-wrap items-center gap-x-6 gap-y-2'}>
          <span><strong>St. Joseph's College of Engineering and Technology</strong>, Palai, Kerala</span>
          <span>Department of Artificial Intelligence and Data Science</span>
          <Sticks />
        </div>
      </footer>
    </div>
  )
}
