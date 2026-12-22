export type LineId = 'E' | 'C' | 'D'

export type Line = {
  id: LineId
  name: string
  color: string
  badgeBg: string
  badgeFg: string
  status: string
  tone: 'ok' | 'warn'
  note: string
}

export const LINES: Record<LineId, Line> = {
  E: {
    id: 'E', name: 'Education', color: '#f4c427', badgeBg: '#f4c427', badgeFg: '#1d223b',
    status: 'Good service', tone: 'ok',
    note: 'BSc, MA, a bootcamp and a UX certificate. Still running.',
  },
  C: {
    id: 'C', name: 'Code', color: '#2eb67d', badgeBg: '#2eb67d', badgeFg: '#1d223b',
    status: 'Part service', tone: 'warn',
    note: 'Still runs for prototypes and engineer chats: React, Node.js, Git.',
  },
  D: {
    id: 'D', name: 'Design', color: '#506bff', badgeBg: '#3252ff', badgeFg: '#ffffff',
    status: 'Good service', tone: 'ok',
    note: 'Two trains running: Knock and the cybersecurity platform.',
  },
}

export type Station = {
  id: string
  name: string
  /** Shorter name for the station's sign, when the full one is long. */
  signName?: string
  /** Short date label for the map. */
  short: string
  lines: LineId[]
  label: 'above' | 'below' | 'right'
  kind: string
  role: string
  where: string
  dates: string
  ride: string
  notes: string[]
  /** Optional skill tags, grouped. */
  skills?: { group: string; items: string[] }[]
  /** Optional standout moment, shown as a callout. */
  highlight?: { label: string; title: string; body: string; link?: { href: string; text: string } }
}

/** Oldest first. Map coordinates live in NODES under the same id. */
export const STATIONS: Station[] = [
  {
    id: 'reichman', name: 'Reichman University', short: '2014–17', lines: ['E'], label: 'below',
    kind: 'Education line', role: 'BSc Business Administration', where: 'Herzliya',
    dates: '2014 – 2017', ride: '3 yrs',
    notes: ['Graduated cum laude, 89/100.', 'Specialized in marketing.'],
  },
  {
    id: 'marangoni', name: 'Istituto Marangoni', short: '2019–21', lines: ['E'], label: 'below',
    kind: 'Education line', role: 'MA Luxury Brand Management', where: 'London',
    dates: '2019 – 2021', ride: '2 yrs',
    notes: [
      'Graduated with distinction.',
      'Thesis: “From Atelier to Algorithm”, on how technology is reshaping the way luxury fashion is designed, sold and experienced.',
      'Studied why luxury brands make people feel differently.',
    ],
  },
  {
    id: 'itc', name: 'ITC Bootcamp', short: '2021–22', lines: ['E', 'C'], label: 'below',
    kind: 'Interchange', role: 'Full-Stack Web Development', where: 'Israel',
    dates: '2021 – 2022', ride: '1 yr',
    notes: ['Changing here to the Code line.', 'A full-time, hands-on program run like a real dev team.'],
    skills: [
      { group: 'Front-end', items: ['HTML', 'CSS', 'Bootstrap', 'JavaScript (ES6)', 'React', 'MUI'] },
      { group: 'Back-end', items: ['Node.js', 'Express', 'MongoDB', 'Firebase'] },
      { group: 'Tools', items: ['REST APIs', 'Git'] },
    ],
  },
  {
    id: 'moveo', name: 'Moveo', short: '2022–23', lines: ['C'], label: 'above',
    kind: 'Code line', role: 'Full-Stack Developer', where: 'Tel Aviv',
    dates: 'Jun 2022 – Jun 2023', ride: '1 yr',
    notes: [
      'Developed React / Node.js applications for cybersecurity systems, using TypeScript, MUI and Storybook.',
      'Built a UI testing suite with the Cypress testing framework.',
    ],
    highlight: {
      label: 'Google Hackathon · Best Mobile App',
      title: 'DayTrip',
      body: 'Won as part of a small dev team. It shaped how I approach product thinking: understanding technical constraints, shipping under pressure and collaborating across disciplines.',
      link: { href: 'https://devpost.com/software/globby', text: 'See the project on Devpost' },
    },
  },
  {
    id: 'google', name: 'Google UX Certificate', signName: 'Google UX', short: '2023', lines: ['E', 'C', 'D'], label: 'right',
    kind: 'Interchange · 3 lines', role: 'UX Design Professional Certificate', where: 'Online',
    dates: '2023', ride: 'Short course',
    notes: [
      'Change here for the Design line.',
      'Studied UX while still working as a developer at Moveo.',
      'UX research, interviews, usability studies and accessible design.',
      'Swapped writing the code for designing the product, and kept the code knowledge.',
    ],
  },
  {
    id: 'gis', name: 'GIS platform', short: '2023–24', lines: ['D'], label: 'below',
    kind: 'Design line', role: 'UX/UI Designer', where: 'Remote',
    dates: 'Jun 2023 – Jul 2024', ride: '1 yr 1 mo',
    notes: [
      'Designed a DMP and a DSP end to end: complex, data-heavy B2B platforms.',
      'Set up and ran the design system behind both, keeping them consistent as they grew.',
      'Shaped the flows through research: personas, interviews and usability tests.',
    ],
  },
  {
    id: 'cyber', name: 'Cybersecurity', short: '2024–now', lines: ['D'], label: 'above',
    kind: 'Design line', role: 'UX/UI Designer', where: 'Remote',
    dates: 'Jul 2024 – now', ride: '2 yrs 5 mos',
    notes: [
      'Leads design for 3 B2B security products, from first concept to live users.',
      'No PM on the team, so also owns product direction: what to build and why.',
      'Defined the first workflows from research with lookalike users, then interviewed real users and iterated.',
      'Built a design system from scratch that all 3 products share, for one consistent experience and faster handoff.',
      'Works hand in hand with frontend developers, drawing on a developer background to keep designs buildable.',
    ],
  },
  {
    id: 'knock', name: 'Knock', short: '2024–now', lines: ['D'], label: 'below',
    kind: 'Design line · freelance branch', role: 'UX/UI Freelancer', where: 'Tel Aviv',
    dates: 'Nov 2024 – now', ride: '2 yrs 1 mo',
    notes: [
      'Designs real-time B2B flows that connect inbound leads with sales reps instantly.',
      'Turns customer feedback into fast iterations, working closely with product and engineering.',
      'Designs within technical limits, so features ship quickly.',
    ],
  },
]

export const STATION_BY_ID = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<string, Station>

/** Where the train ends up after the opening ride, and the default selection. */
export const HOME_STATION = 'knock'

export type Pt = [number, number]

/** Track network in map coordinates (viewBox 1240 × 500). Stations plus the corners between them. */
export const NODES: Record<string, Pt> = {
  reichman: [110, 420],
  marangoni: [330, 420],
  itc: [520, 420],
  google: [800, 300],
  c1: [640, 300],
  moveo: [690, 300],
  d1: [800, 220],
  d2: [880, 140],
  gis: [920, 140],
  fork: [980, 140],
  cyber: [1080, 140],
  k1: [1040, 200],
  knock: [1080, 200],
}

export const EDGES: [string, string][] = [
  ['reichman', 'marangoni'], ['marangoni', 'itc'], ['itc', 'google'],
  ['itc', 'c1'], ['c1', 'moveo'], ['moveo', 'google'],
  ['google', 'd1'], ['d1', 'd2'], ['d2', 'gis'], ['gis', 'fork'],
  ['fork', 'cyber'], ['fork', 'k1'], ['k1', 'knock'],
]

/** The opening ride follows the real order of events, not the shortest route. */
export const INTRO_ROUTE = ['reichman', 'marangoni', 'itc', 'c1', 'moveo', 'google', 'd1', 'd2', 'gis', 'fork', 'k1', 'knock']
