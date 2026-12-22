import { useGSAP } from '@gsap/react'
import { gsap } from 'gsap'
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin'
import { ScrollToPlugin } from 'gsap/ScrollToPlugin'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(useGSAP, DrawSVGPlugin, ScrollToPlugin, ScrollTrigger, SplitText)

export { DrawSVGPlugin, gsap, ScrollTrigger, SplitText, useGSAP }

/** Run motion only for people who haven't asked their system to reduce it. */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)'

// Dev only: lets a headless test drive the timeline in real time.
if (import.meta.env.DEV) Object.assign(window, { __gsap: gsap })
