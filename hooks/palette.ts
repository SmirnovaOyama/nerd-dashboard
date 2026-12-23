/* Oyama Journal's substance colours as flat, matt paper: no gradient, glow, gloss or
   glass anywhere. Its terracotta is left out, its amber gives way to the pixel art's
   gold, which is further from terracotta, and its violets are left out too, since blue,
   violet and pink together on a dark ground read as neon. */
export const HUES = {
  sky: '#4284c5',
  mint: '#3fb785',
  pink: '#dd7aa2',
  gold: '#e2ae45',
  teal: '#009a9b',
  paleBlue: '#59b1d6',
  rose: '#c34e54',
} as const

export type Hue = keyof typeof HUES

const WHITE = '#ffffff'
export const NIGHT = '#181714' // the journal's dark `bg`, a warm near-black

const channels = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))

// `share` of `b` in `a`.
export function mix(a: string, b: string, share: number): string {
  const to = channels(b)

  return `#${channels(a)
    .map((value, index) => Math.round(value + ((to[index] ?? 0) - value) * share).toString(16).padStart(2, '0'))
    .join('')}`
}

// How full, in the journal's four steps of tolerance, each one flat colour: 0 to 100.
export function zone(percent: number): string {
  return percent < 25 ? HUES.mint : percent < 50 ? HUES.sky : percent < 75 ? HUES.gold : HUES.rose
}

/* Each hue as a card draws it: `bg` its paper, `pill` a lighter patch on that,
   `ink` its words. Day first, then night. */
export function shades(hue: Hue) {
  const color = HUES[hue]

  return {
    bg: [mix(WHITE, color, 0.24), mix(NIGHT, color, 0.26)],
    pill: [mix(WHITE, color, 0.05), mix(NIGHT, color, 0.42)],
    ink: [mix(color, NIGHT, 0.6), mix(color, WHITE, 0.6)],
  } as const
}

const FIXED: Record<string, Hue> = {
  // tools
  Bash: 'sky',
  Read: 'mint',
  Edit: 'pink',
  Write: 'gold',
  Agent: 'teal',
  Skill: 'rose',
  Connector: 'paleBlue',
  // file endings
  ts: 'sky',
  tsx: 'sky',
  js: 'gold',
  jsx: 'gold',
  json: 'mint',
  css: 'pink',
  html: 'rose',
  md: 'gold',
  py: 'teal',
  swift: 'rose',
  kt: 'mint',
}
const OTHERS: readonly Hue[] = ['paleBlue', 'teal', 'rose', 'gold', 'pink', 'mint']

// The same name always gets the same colour.
export function hueOf(name: string): Hue {
  const sum = [...name].reduce((total, letter) => total + (letter.codePointAt(0) ?? 0), 0)

  return FIXED[name] ?? OTHERS[sum % OTHERS.length] ?? 'teal'
}
