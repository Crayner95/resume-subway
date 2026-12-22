import { IconDeviceMobileRotated } from '@tabler/icons-react'

/** Phones held upright: the ride only runs sideways, like the view from a train window. */
export function RotatePrompt() {
  return (
    <div role="alert" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#0b0c0f] px-10 text-center text-white">
      <span className="rotate-hint flex size-20 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#f4c427]">
        <IconDeviceMobileRotated size={40} stroke={1.75} aria-hidden />
      </span>
      <h1 className="m-0 font-serif text-[28px] font-semibold leading-tight">Turn your phone sideways</h1>
      <p className="m-0 max-w-[30ch] text-[17px] leading-normal text-[#cdd0d6]">
        The ride runs in landscape, like the view from a train window.
      </p>
      <span className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8b8f98]">Platform 1 · Now boarding</span>
    </div>
  )
}
