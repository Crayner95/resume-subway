import { FlapText } from './FlapText'

const ROWS = [
  { time: 'NOW', dest: 'PRODUCT DESIGNER · YOUR TEAM', platform: '1', status: 'BOARDING', live: true },
  { time: 'ALWAYS', dest: 'LEARNING SOMETHING NEW', platform: '2', status: 'ON TIME', live: false },
]

export function DepartureBoard({ ready }: { ready: boolean }) {
  return (
    <section aria-label="Departures" className="overflow-x-auto rounded-xl bg-board px-4 py-4 font-mono text-edu md:px-5">
      <div className="hidden grid-cols-[90px_minmax(260px,1fr)_90px_120px] gap-4 border-b border-ink-80 pb-2 text-[12px] uppercase tracking-[.08em] text-[#b4b5be] md:grid">
        <span>Time</span>
        <span>Destination</span>
        <span>Platform</span>
        <span>Status</span>
      </div>
      {ROWS.map((r, i) => (
        <div key={r.dest} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 pt-3 text-[14px] font-bold md:grid-cols-[90px_minmax(260px,1fr)_90px_120px] md:text-[16px]">
          <FlapText ready={ready} text={r.time} delay={0.2 + i * 0.4} className="hidden md:inline" />
          <FlapText ready={ready} text={r.dest} delay={0.25 + i * 0.4} />
          <FlapText ready={ready} text={r.platform} delay={0.6 + i * 0.4} className="hidden md:inline" />
          <FlapText ready={ready} text={r.status} delay={0.7 + i * 0.4} className={r.live ? 'text-[#6dcca4]' : ''} />
        </div>
      ))}
    </section>
  )
}
