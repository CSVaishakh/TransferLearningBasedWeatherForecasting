import { ClipboardCheck } from 'lucide-react'
import { api, useApi } from '../api'
import { Load } from '../components/States'
import { PageHead, Region } from '../components/ui'

export default function Review() {
  const q = useApi(api.reviewStatus, [])
  return (
    <>
      <PageHead title="Review Tool" sub="Check and correct OCR'd register cells (team tool)" />
      <Region>
        <Load q={q} height={160}>
          {(s) =>
            s.available ? (
              <p className="px-4 py-8 text-center text-chalk-2">
                {s.queue} of {s.cells} cells need review. The keyboard review interface is not built yet.
              </p>
            ) : (
              <div className="grid justify-items-center gap-2 px-4 py-10 text-center text-chalk-2">
                <ClipboardCheck size={40} className="text-chalk-3" aria-hidden />
                <p className="font-hand text-2xl font-bold text-chalk">Nothing to review yet.</p>
                <p>{s.reason}</p>
                <p className="max-w-[64ch] text-sm text-chalk-3">
                  The OCR pipeline writes <code>data/sjcet/cells.csv</code>, for example once the 2017+ phone photos are processed.
                </p>
              </div>
            )
          }
        </Load>
      </Region>
    </>
  )
}
