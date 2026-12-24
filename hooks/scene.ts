/* A picture as a tree of keyed marks, and how one picture turns into the next.

   A mark with the same key in both pictures eases from where it was: every keyframe
   says only where it starts, so a mark at rest is always where the markup puts it, and
   reduced motion simply shows that. Sizes and places go on the journal's `--ease-spring`,
   and a number rolls as its Odometer does: each digit through the ones between, up when
   the number rises and down when it falls. */

import { bare, type Reading, readings } from './kana'

type Place = Record<string, number | string>
type Shape = { kind: 'shape'; key: string; tag: 'rect' | 'circle' | 'path'; at: Place; rest: string; enter: Place | undefined }
type Words = { kind: 'words'; key: string; text: string; x: number; y: number; size: number; weight: number; as: string; anchor: 'start' | 'middle' | 'end'; over: readonly Reading[] }
// `within` keeps a group's marks inside that size, which eases like any other.
type Within = { width: number; height: number; rx: number }
type Group = { kind: 'group'; key: string; x: number; y: number; marks: readonly Mark[]; within: Within | undefined }
type Plain = { kind: 'plain'; key: string; markup: string }
export type Mark = Shape | Words | Group | Plain

export type Scene = { width: number; height: number; root: Group; alt: string; lang?: string }
export type Drawing = { source: string; height: number; isMoving: boolean }

export const EASE_MS = 560
const ROLL_MS = 380
const FADE_MS = 220
const SPRING =
  'linear(0,.045 4.2%,.145 8.3%,.265 12.5%,.386 16.7%,.497 20.8%,.595 25%,.677 29.2%,.746 33.3%,.801 37.5%,.846 41.7%,.881 45.8%,.909 50%,.93 54.2%,.947 58.3%,.96 62.5%,.97 66.7%,.977 70.8%,.983 75%,.987 79.2%,.99 83.3%,.993 87.5%,.995 91.7%,.996 95.8%,1)'
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif"
// Without a face of its own, Japanese can come out in the Chinese shapes of its characters.
const FONTS: Record<string, string> = { ja: "system-ui, -apple-system, 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans CJK JP', sans-serif" }

// A colour changes at once: blue on its way to gold would go through grey.
const COLORS = new Set(['fill', 'stroke'])

const round = (value: number) => Math.round(value * 100) / 100

export const shape = (key: string, tag: Shape['tag'], at: Place, rest = '', enter?: Place): Mark => ({ kind: 'shape', key, tag, at, rest, enter })
export const group = (key: string, x: number, y: number, marks: readonly Mark[], within?: Within): Group => ({ kind: 'group', key, x, y, marks, within })
export const plain = (key: string, markup: string): Mark => ({ kind: 'plain', key, markup })

/* The system face's own widths, in ems, from the space to the tilde, with tabular
   figures: near enough to cut a line, and to set a rolling digit where it will rest. */
const LETTERS = [
  27, 32, 50, 64, 64, 96, 72, 31, 39, 39, 47, 64, 31, 47, 31, 31, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 31, 31, 64, 64, 64, 52, 92, 69, 66,
  72, 73, 60, 57, 75, 75, 28, 55, 67, 57, 88, 75, 77, 64, 77, 66, 64, 64, 74, 68, 98, 69, 67, 66, 39, 31, 39, 64, 55, 49, 56, 62, 56, 62, 58,
  37, 62, 60, 25, 25, 56, 26, 88, 59, 59, 62, 62, 40, 52, 38, 59, 55, 79, 54, 56, 54, 39, 27, 39, 64,
]
const FACES: Record<string, Record<string, number>> = {
  '13/400': { '0': 0.624, '.': 0.291, ':': 0.291, '%': 0.919, k: 0.537, M: 0.868, ' ': 0.275 },
  '13/500': { '0': 0.638, '.': 0.308, ':': 0.308, '%': 0.956, k: 0.557, M: 0.879, ' ': 0.268 },
  '13/600': { '0': 0.652, '.': 0.325, ':': 0.325, '%': 0.993, k: 0.576, M: 0.89, ' ': 0.26 },
  '20/600': { '0': 0.629, '.': 0.285, ':': 0.285, '%': 0.944, $: 0.629, U: 0.719, S: 0.629, ' ': 0.228 },
  '23/600': { '0': 0.637, '.': 0.26, ':': 0.26, '%': 0.903, ' ': 0.217 },
  '26/600': { '0': 0.644, '.': 0.25, ':': 0.25, '%': 0.883, $: 0.644, U: 0.716, S: 0.631, ' ': 0.214 },
}

const isDigit = (letter: string | undefined) => letter !== undefined && letter >= '0' && letter <= '9'

export function measure(text: string, size: number, weight = 500): number {
  const face = FACES[`${size}/${weight}`]
  let ems = 0

  for (const letter of bare(text)) {
    const code = letter.codePointAt(0) ?? 0
    ems +=
      face?.[isDigit(letter) ? '0' : letter] ??
      (code >= 0x1f000 ? 1.35 : code >= 0x2e80 ? 1 : letter === '…' ? 0.85 : (LETTERS[code - 32] ?? 64) / 100)
  }

  return ems * size
}

function fit(text: string, room: number, size: number, weight: number) {
  if (measure(text, size, weight) <= room) {
    return text
  }

  let kept = [...text]

  while (kept.length > 1 && measure(`${kept.join('')}…`, size, weight) > room) {
    kept = kept.slice(0, -1)
  }

  return `${kept.join('').trimEnd()}…`
}

type Say = { size?: number; weight?: number; as?: string; end?: true; middle?: true; room?: number }

export function say(key: string, text: string, x: number, y: number, { size = 13, weight = 400, as = 't', end, middle, room }: Say = {}): Mark {
  const { text: all, over } = readings(text)
  const shown = room === undefined ? all : fit(all, room, size, weight)

  return {
    kind: 'words',
    key,
    text: shown,
    over: shown === all ? over : over.filter(({ to }) => to < [...shown].length),
    x: round(x),
    y: round(y),
    size,
    weight,
    as,
    anchor: end ? 'end' : middle ? 'middle' : 'start',
  }
}

// Every word from outside goes through here on its way into the markup.
const clean = (text: string) =>
  text
    .replace(/[\u0000-\u001f\u007f-\u009f\ufffe\uffff]|\p{Surrogate}/gu, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

// What a line counts, to tell a rise from a fall: "86k of 200k" is 86,000.
function amount(text: string) {
  const [, figure = '0', unit] = /(\d[\d.]*)([kM]?)/.exec(text) ?? []

  return Number.parseFloat(figure) * (unit === 'M' ? 1e6 : unit === 'k' ? 1e3 : 1)
}

const pattern = (text: string) => text.replace(/\d/g, '0')

// `before` is the picture on screen. Without it, or with the same one, nothing moves.
export function draw(scene: Scene, paint: string, before?: Scene): Drawing {
  const starts = new Map<string, string>()
  const windows = new Set<number>()
  const clips: string[] = []

  // An animation from `start` to wherever the markup leaves the mark.
  function from(start: string, ms = EASE_MS, ease: 's' | 'r' = 's') {
    const name = starts.get(start) ?? `m${starts.size}`
    starts.set(start, name)

    return `animation:${name} ${ms}ms var(--${ease})`
  }

  const css = (at: Place) =>
    Object.entries(at)
      .map(([name, value]) => `${name}:${typeof value === 'number' ? `${round(value)}px` : value}`)
      .join(';')

  function drawShape({ tag, at, rest, enter }: Shape, was?: Shape, isNew = false) {
    const moved = was === undefined ? (isNew ? enter : undefined) : Object.fromEntries(Object.entries(was.at).filter(([name, value]) => at[name] !== value && !COLORS.has(name)))
    const start = moved === undefined || Object.keys(moved).length === 0 ? '' : ` style="${from(css(moved))}"`
    const attributes = Object.entries(at)
      .map(([name, value]) => `${name}="${typeof value === 'number' ? round(value) : value}"`)
      .join(' ')

    return `<${tag} ${attributes} ${rest}${start}/>`
  }

  const smallOf = (size: number) => Math.max(7, size * 0.5)

  /* A line is set by its outermost letters, so a reading wider than the word at that end of the
     line would push the word in. This is how far it hangs over, to take back. */
  function hang({ text, size, anchor, over }: Words) {
    const end = anchor === 'start' ? over.find(({ from: first }) => first === 0) : anchor === 'end' ? over.find(({ to }) => to === [...text].length) : undefined
    const wide = end === undefined ? 0 : Math.max(0, ([...end.kana].length * smallOf(size) - (end.to - end.from) * size) / 2)

    return anchor === 'start' ? -wide : wide
  }

  /* The letters with their readings. Each goes back over its characters, which are as wide as the
     line is tall, and what follows goes on from where they end, so nothing has to be measured. */
  function read({ over, size }: Words, letters: readonly string[]) {
    if (over.length === 0) {
      return letters.join('')
    }

    const small = smallOf(size)
    const up = round(size * 0.94)
    const drawn = [...letters]

    for (const { from: first, to, kana } of over) {
      const [under, above] = [(to - first) * size, [...kana].length * small]
      const next = drawn[to]
      drawn[to - 1] += `<tspan font-size="${small}" font-weight="500" dx="${round(-(under + above) / 2)}" dy="${-up}">${clean(kana)}</tspan>`

      if (next !== undefined) {
        drawn[to] = `<tspan dx="${round((under - above) / 2)}" dy="${up}">${next}</tspan>`
      }
    }

    return drawn.join('')
  }

  const written = (words: Words) => read(words, [...words.text].map(clean))

  const line = (words: Words, inner: string, style = '') => {
    const { x, y, size, weight, as, anchor } = words

    return `<text class="${as}" x="${round(x + hang(words))}" y="${y}" font-size="${size}" font-weight="${weight}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}${style === '' ? '' : ` style="${style}"`}>${inner}</text>`
  }

  // One place of a number: a window a line tall, onto the digits between the old and the new.
  function reel(words: Words, index: number, was: number, isUp: boolean) {
    const { text, size, weight, as, anchor } = words
    const digit = Number(text[index])
    const steps = (isUp ? digit - was + 10 : was - digit + 10) % 10
    const cell = size * 1.4
    const long = measure(text[index] ?? '', size, weight)
    const lead = measure(text.slice(0, index), size, weight)
    const whole = measure(text, size, weight)
    const x = words.x + lead - (anchor === 'end' ? whole : anchor === 'middle' ? whole / 2 : 0)
    const pad = size * 0.1
    windows.add(size)

    const digits = Array.from({ length: steps + 1 }, (_, back) => {
      const shown = (isUp ? digit - back + 10 : digit + back) % 10

      return `<text x="${round(pad + long / 2)}" y="${round(size * 1.05 + (isUp ? -back : back) * cell)}">${shown}</text>`
    }).join('')

    return (
      `<svg x="${round(x - pad)}" y="${round(words.y - size * 1.05)}" width="${round(long + 2 * pad)}" height="${round(cell)}" class="${as}" font-size="${size}" font-weight="${weight}" text-anchor="middle">` +
      `<g mask="url(#w${size})"><g style="${from(`transform:translateY(${round((isUp ? steps : -steps) * cell)}px)`, ROLL_MS, 'r')}">${digits}</g></g></svg>`
    )
  }

  function drawWords(words: Words, was?: Words) {
    if (was === undefined || (was.text === words.text && was.x === words.x && was.y === words.y)) {
      return line(words, written(words))
    }

    const [dx, dy] = [round(was.x - words.x), round(was.y - words.y)]
    const slide = dx === 0 && dy === 0 ? '' : from(`transform:translate(${dx}px,${dy}px)`)

    if (was.text === words.text) {
      return line(words, written(words), slide)
    }

    const isUp = amount(words.text) >= amount(was.text)
    const isSame = pattern(was.text) === pattern(words.text) && was.size === words.size && was.anchor === words.anchor
    let drawn

    if (isSame) {
      // The digits that change are clear in the line itself, and roll over their own places.
      const reels: string[] = []
      const inner = read(
        words,
        [...words.text].map((letter, index) => {
          if (letter === was.text[index] || !isDigit(letter)) {
            return clean(letter)
          }

          reels.push(reel(words, index, Number(was.text[index]), isUp))

          return `<tspan fill-opacity="0">${letter}</tspan>`
        }),
      )
      drawn = line(words, inner) + reels.join('')
    } else {
      // Another length, or other words: the whole line rolls over.
      const far = round(words.size * 0.8 * (isUp ? 1 : -1))
      drawn =
        line({ ...was, x: words.x, y: words.y }, written(was), `opacity:0;transform:translateY(${-far}px);${from('opacity:1;transform:none', ROLL_MS, 'r')}`) +
        line(words, written(words), from(`opacity:0;transform:translateY(${far}px)`, ROLL_MS, 'r'))
    }

    return slide === '' ? drawn : `<g style="${slide}">${drawn}</g>`
  }

  function drawGroup({ x, y, marks, within }: Group, was?: Group): string {
    const old = new Map(was?.marks.map(mark => [mark.key, mark]))
    const present = new Set(marks.map(mark => mark.key))
    const leaving = (was?.marks ?? [])
      .filter(mark => !present.has(mark.key))
      .map(mark => `<g style="opacity:0;${from('opacity:1', FADE_MS)}">${drawMark(mark)}</g>`)
    const inside = marks.map(mark => {
      const before = old.get(mark.key)

      if (was === undefined || before !== undefined) {
        return drawMark(mark, before)
      }

      return mark.kind === 'shape' && mark.enter !== undefined
        ? drawShape(mark, undefined, true)
        : `<g style="transform-box:fill-box;transform-origin:center;${from(`opacity:0${mark.kind === 'shape' ? ';transform:scale(.4)' : ''}`)}">${drawMark(mark)}</g>`
    })
    const slide = was === undefined || (was.x === x && was.y === y) ? '' : `;${from(`transform:translate(${round(was.x)}px,${round(was.y)}px)`)}`

    // A card's paper comes first, and what leaves fades out on top of it.
    const all = [...inside.slice(0, 1), ...leaving, ...inside.slice(1)].join('')

    if (within === undefined || was?.within === undefined || was.within.height === within.height) {
      return `<g style="transform:translate(${round(x)}px,${round(y)}px)${slide}">${all}</g>`
    }

    const id = `c${clips.length}`
    clips.push(
      `<clipPath id="${id}"><rect width="${round(within.width)}" height="${round(within.height)}" rx="${within.rx}" style="${from(`height:${round(was.within.height)}px`)}"/></clipPath>`,
    )

    return `<g style="transform:translate(${round(x)}px,${round(y)}px)${slide}"><g clip-path="url(#${id})">${all}</g></g>`
  }

  function drawMark(mark: Mark, was?: Mark): string {
    switch (mark.kind) {
      case 'shape':
        return drawShape(mark, was?.kind === 'shape' && was.tag === mark.tag ? was : undefined)
      case 'words':
        return drawWords(mark, was?.kind === 'words' ? was : undefined)
      case 'group':
        return drawGroup(mark, was?.kind === 'group' ? was : undefined)
      case 'plain':
        return mark.markup
    }
  }

  const body = drawGroup(scene.root, before?.root)
  const isMoving = starts.size > 0
  // A picture that shrinks keeps its old height until everything has landed.
  const height = round(isMoving ? Math.max(scene.height, before?.height ?? 0) : scene.height)
  const motion = isMoving
    ? `svg{--s:${SPRING};--r:cubic-bezier(.65,0,.35,1)}${[...starts].map(([start, name]) => `@keyframes ${name}{from{${start}}}`).join('')}@media (prefers-reduced-motion:reduce){*{animation:none!important}}`
    : ''
  // A digit thins away at the edge of its window instead of being cut there.
  const masks = [...windows]
    .map(size => {
      const strip = (top: number, tall: number, opacity: number) =>
        `<rect x="0" y="${round(top * size)}" width="${size * 2}" height="${round(tall * size)}" fill="#fff" fill-opacity="${opacity}"/>`

      return `<mask id="w${size}" maskUnits="userSpaceOnUse" x="0" y="0" width="${size * 2}" height="${round(size * 1.4)}">${strip(0, 0.08, 0.15)}${strip(0.08, 0.08, 0.4)}${strip(0.16, 0.08, 0.7)}${strip(0.24, 0.92, 1)}${strip(1.16, 0.08, 0.7)}${strip(1.24, 0.08, 0.4)}${strip(1.32, 0.08, 0.15)}</mask>`
    })
    .join('')

  // The surface is told the height, so in a pane a little narrower than the picture it
  // fits by its width alone, with no gap under it.
  return {
    height,
    source:
      `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${height}" viewBox="0 0 ${scene.width} ${height}" preserveAspectRatio="none" font-family="${FONTS[scene.lang ?? ''] ?? FONT}" lang="${scene.lang ?? 'en'}" xml:lang="${scene.lang ?? 'en'}" style="font-variant-numeric:tabular-nums">` +
      `<style>${paint}${motion}</style>${masks === '' && clips.length === 0 ? '' : `<defs>${masks}${clips.join('')}</defs>`}${body}</svg>`,
    isMoving,
  }
}
