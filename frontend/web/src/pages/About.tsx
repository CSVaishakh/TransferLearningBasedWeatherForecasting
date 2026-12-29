import { ArrowRight } from 'lucide-react'
import { cx, grid, handBox } from '../components/classes'
import { PageHead, Region, RegionHead } from '../components/ui'

const STEPS = [
  { t: 'Register', d: 'Handwritten daily readings at SJCET (rain, dry/wet bulb, min/max), July 2010 – June 2022' },
  { t: 'Digitize', d: 'Every page transcribed, then checked against monthly rain totals and physical rules' },
  { t: 'Pretrain', d: 'Graph neural network learns regional weather from 36 years of reanalysis and NOAA stations' },
  { t: 'Fine-tune', d: 'The pretrained network is adapted to the SJCET register (2010–2013)' },
  { t: 'Forecast', d: 'Max/min temperature and rain at SJCET up to 6 days ahead: scored on 2015–2016, and live from the latest data' },
]

const TEAM = ['C S Vaishakh (SJC23AD025)', 'Elisha Anto (SJC23AD032)', 'Jeffin James Mathew (SJC23AD037)', 'Rahul Sarang (SJC23AD061)']

const list = 'grid list-disc gap-2 pl-5 text-chalk-2 marker:text-yellow'

export default function About() {
  return (
    <>
      <PageHead title="About the project" sub="Transfer-learning based weather forecasting from historical paper registers" />

      <Region>
        <RegionHead title="The idea" />
        <p className="max-w-[78ch] text-chalk-2">
          SJCET has kept a paper weather register for years, but a few years of one station is far too little data to train a forecasting model on its
          own. This project digitizes the register, pretrains a graph neural network on plentiful regional data, and then fine-tunes it on the college's
          own readings. The Results page measures how much that pretraining helps.
        </p>
        <ol className="mt-6 flex flex-wrap items-stretch gap-3" aria-label="Pipeline">
          {STEPS.map((s, i) => (
            <li key={s.t} className="contents">
              {i > 0 && <ArrowRight className="flex-none self-center text-chalk-2" size={20} aria-hidden />}
              <div className={cx('flex-[1_1_160px] border-[1.5px] border-chalk/45 px-4 pt-4 pb-[18px]', handBox)}>
                <strong className="mb-1.5 block font-hand text-[21px] text-yellow">{s.t}</strong>
                <span className="text-[15px] text-chalk-2">{s.d}</span>
              </div>
            </li>
          ))}
        </ol>
      </Region>

      <section className={cx(grid.two, 'mt-12')}>
        <Region>
          <RegionHead title="Model" />
          <ul className={list}>
            <li>1,062 reanalysis grid nodes (1° over India, 0.5° over Kerala), 6 NOAA stations and the SJCET register, linked to their 8 nearest neighbours</li>
            <li>Each node sees its last 7 days of 9 variables; 4 rounds of attention-based message passing; one output block per lead day (1–6 days ahead)</li>
            <li>Stage 1: reanalysis only · Stage 2: + NOAA stations · Stage 3: SJCET</li>
            <li>Trained 1990–2013, validated on 2014, tested on 2015–2016; the fine-tuning length is chosen by cross-validation over 2011–2014</li>
          </ul>
        </Region>
        <Region>
          <RegionHead title="Data sources" />
          <ul className={list}>
            <li><strong className="text-chalk">SJCET weather register</strong>, St. Joseph's College of Engineering and Technology, Palai</li>
            <li><strong className="text-chalk">NASA POWER</strong> daily reanalysis (MERRA-2 based), NASA Langley Research Center</li>
            <li><strong className="text-chalk">NOAA GSOD</strong> Global Surface Summary of the Day (to August 2025) and its successor SSOD, NOAA National Centers for Environmental Information</li>
            <li>Map tiles © OpenStreetMap contributors</li>
          </ul>
        </Region>
      </section>

      <Region className="mt-12">
        <RegionHead title="Team" />
        <ul className={list}>
          {TEAM.map((m) => <li key={m}>{m}</li>)}
        </ul>
        <p className="mt-4 text-chalk-2">
          Guided by <strong className="text-chalk">Ms. Neethu Tom</strong>, Assistant Professor, Department of Artificial Intelligence and Data Science,
          St. Joseph's College of Engineering and Technology, Palai.
        </p>
      </Region>
    </>
  )
}
