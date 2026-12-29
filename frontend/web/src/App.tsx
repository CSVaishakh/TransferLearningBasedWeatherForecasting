import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { BarChart3, ClipboardCheck, Cloud, Info, LineChart } from 'lucide-react'
import { fmtDate, todayIST } from './api'
import { cx, handRound, wrap } from './components/classes'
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

const navClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'inline-flex items-center gap-2 whitespace-nowrap px-3 py-1 font-hand text-lg leading-tight no-underline md:px-3.5 md:text-xl',
    handRound,
    isActive ? 'text-chalk ring-2 ring-yellow' : 'text-chalk-2 hover:text-chalk',
  )

/** The faint 40 px ruled grid of the board. */
const boardGrid =
  'bg-board bg-[linear-gradient(rgb(236_235_227/0.06)_1px,transparent_1px),linear-gradient(90deg,rgb(236_235_227/0.06)_1px,transparent_1px)] bg-size-[40px_40px]'

const STICKS = [
  { w: 'w-14', c: 'bg-chalk' },
  { w: 'w-10', c: 'bg-yellow' },
  { w: 'w-12', c: 'bg-pink' },
  { w: 'w-8', c: 'bg-blue' },
]

export default function App() {
  const today = todayIST()
  return (
    <div className={cx('grid min-h-screen grid-rows-[auto_1fr_auto] font-sans text-base leading-normal text-chalk antialiased selection:bg-yellow selection:text-board [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-3 [&_:focus-visible]:outline-yellow', boardGrid)}>
      <header className={cx(wrap, 'pt-4 md:pt-6')}>
        <div className="flex flex-wrap items-end gap-x-9 gap-y-3 border-b-2 border-chalk/40 pb-3.5 lg:flex-nowrap">
          <NavLink to="/forecast" className="grid flex-none leading-none text-chalk no-underline" aria-label="SJCET Weather Forecasting, home">
            <span className="font-hand text-[26px] font-bold md:text-[30px]">SJCET</span>
            <span className="mt-1 font-hand text-[17px] text-chalk-2">Weather Forecasting</span>
          </NavLink>
          <nav className="order-3 flex min-w-0 flex-[1_0_100%] flex-wrap items-center gap-x-1.5 gap-y-2 lg:order-none lg:flex-1 lg:flex-nowrap" aria-label="Main">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={navClass}>
                <Icon size={17} strokeWidth={1.8} className="opacity-80" aria-hidden /> {label}
              </NavLink>
            ))}
            <span className="mx-2 border-l-2 border-chalk/20 pl-4 text-sm whitespace-nowrap text-chalk-3 md:ml-4">Team tools</span>
            <NavLink to="/review" className={navClass}>
              <ClipboardCheck size={17} strokeWidth={1.8} className="opacity-80" aria-hidden /> Review Tool
            </NavLink>
          </nav>
          <time className="ml-auto flex-none font-hand text-lg whitespace-nowrap text-chalk-2" dateTime={today}>
            <span className="mr-1.5 hidden text-chalk-3 xl:inline">Today</span>
            {fmtDate(today, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          </time>
        </div>
      </header>

      <main className={cx(wrap, 'pt-7 pb-12 md:pt-9 md:pb-16')}>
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

      {/* the wooden chalk tray along the foot of the board */}
      <footer className="mt-6 border-t-2 border-[#7a5a40] bg-linear-to-b from-wood to-wood-2 pt-4 pb-3.5 text-sm text-wood-text shadow-[0_-6px_14px_rgb(0_0_0/0.35)]">
        <div className={cx(wrap, 'flex flex-wrap items-center gap-x-6 gap-y-2')}>
          <span><strong>St. Joseph's College of Engineering and Technology</strong>, Palai, Kerala</span>
          <span>Department of Artificial Intelligence and Data Science</span>
          <span className="ml-auto hidden items-end gap-2.5 md:flex" aria-hidden>
            {STICKS.map((s) => (
              <i key={s.w} className={cx(s.c, s.w, 'block h-[9px] rounded-[4px_3px_3px_4px] shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]')} />
            ))}
          </span>
        </div>
      </footer>
    </div>
  )
}
