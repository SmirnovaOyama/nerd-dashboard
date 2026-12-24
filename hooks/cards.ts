/* The dashboard's cards. Each is laid out in points from its own top left, and `stack`
   sets them one under another in one picture, so that when a card grows the ones below
   can slide. A card with a button under it is the last of its picture. `width` is the pane's, and the surface scales the picture down if that is
   ever too wide. */
import type { Activity, ChangedFile, Helper, Usage } from '../types'
import { fileKind, FILES, ICONS } from './icons'
import { type Hue, HUES, hueOf, shades, zone } from './palette'
import { group, type Mark, measure, plain, say, type Scene, shape } from './scene'
import { clock, helperState, limitName, limitReset, moment, splitPath, tokens } from './words'

/* A place on a card that can be pressed. The picture draws the control, and the surface lays a
   clear button over it. */
export type Spot = { key: 'newer' | 'older' | 'side'; label: string; x: number; y: number; width: number }
export type Card = { key: string; height: number; marks: readonly Mark[]; alt: string; spots?: readonly Spot[] }

// The rows a list shows: `size` of them, from the one numbered `from`. `isDrawn` puts the controls on the card.
export type Page = { from: number; size: number; isDrawn?: boolean }

const PAD = 16
const GAP = 6
const ROUND = 20
const NEARLY_FULL = 90
// From one row of a list to the next.
export const PITCH = { calls: 24, helpers: 44, files: 46 }

const PLAIN =
  '.t{fill:#181714}.m{fill:#4f4d46}.r{fill:#a7a49e}.up{fill:#0a5f40}.down{fill:#a81f1f}.n-b{fill:#f0eee9}.n-p{fill:#ffffff}.n-i{fill:#4f4d46;color:#4f4d46}' +
  '@media (prefers-color-scheme:dark){.t{fill:#fbfbf9}.m{fill:#d0cdc8}.r{fill:#6b6860}.up{fill:#a5dcc0}.down{fill:#f5aaa6}.n-b{fill:#2c2a26}.n-p{fill:#3d3a35}.n-i{fill:#d0cdc8;color:#d0cdc8}}'

const hueRules = (mode: 0 | 1) =>
  (Object.keys(HUES) as Hue[])
    .map(hue => {
      const { bg, pill, ink } = shades(hue)

      return `.${hue}-b{fill:${bg[mode]}}.${hue}-p{fill:${pill[mode]}}.${hue}-i{fill:${ink[mode]};color:${ink[mode]}}`
    })
    .join('')

export const PAINT = `${PLAIN}${hueRules(0)}@media (prefers-color-scheme:dark){${hueRules(1)}}`

/* `n` is plain paper, for the card whose own marks are every colour. */
type Paper = Hue | 'n'

const icon = (name: keyof typeof ICONS, hue: Paper, x: number, y: number, size = 20) =>
  plain(
    `icon-${name}`,
    `<svg class="${hue}-i" x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" style="fill:none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`,
  )

const paper = (hue: Paper, x: number, width: number, height: number) =>
  shape(`paper-${hue}`, 'rect', { x, y: 0, width, height, rx: ROUND }, `class="${hue}-b"`)

const head = (name: keyof typeof ICONS, hue: Paper, title: string, width: number, aside = ''): Mark[] => [
  icon(name, hue, PAD - 1, 13),
  say('title', title, PAD + 27, 28, { size: 15, weight: 600, as: `${hue}-i` }),
  ...(aside === '' ? [] : [say('aside', aside, width - PAD, 28, { as: `${hue}-i`, weight: 500, end: true })]),
]

export const SPOT = 28 // how tall a pressed place is
const DOT = 24 // a round button

/* Newer and older, as round buttons with the range between them, ending at the right edge. The
   range is cut short where there's no room for it after `left`. */
function turner(hue: Paper, { from, size, isDrawn }: Page, total: number, left: number, width: number, middle: number): { marks: Mark[]; spots: Spot[] } {
  if (isDrawn !== true || total <= size) {
    return { marks: [], spots: [] }
  }

  const last = Math.min(total, from + size)
  const end = width - PAD
  // As wide as the widest page's, so that the buttons stay where they are.
  const wide = (text: string) => measure(text, 13, 500) + 8
  const said = [
    { text: `${from + 1}–${last} of ${total}`, long: wide(`${total}–${total} of ${total}`) },
    { text: `${from + 1}–${last}`, long: wide(`${total}–${total}`) },
  ].find(({ long }) => end - 2 * DOT - long >= left) ?? { text: '', long: 6 }
  const first = end - 2 * DOT - said.long
  const button = (key: 'newer' | 'older', x: number, isOn: boolean, path: string) =>
    plain(
      key,
      `<g${isOn ? '' : ' opacity=".45"'}><circle class="${hue}-p" cx="${x + DOT / 2}" cy="${middle}" r="${DOT / 2}"/><svg class="${hue}-i" x="${x + 3}" y="${middle - 9}" width="18" height="18" viewBox="0 0 24 24" style="fill:none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></g>`,
    )
  const spot = (key: 'newer' | 'older', x: number): Spot => ({ key, label: key === 'newer' ? 'Newer' : 'Older', x: x - 2, y: middle - SPOT / 2, width: SPOT })

  return {
    marks: [
      button('newer', first, from > 0, '<path d="M13.8 7.4c-1.6 1.4-3.1 2.9-4.5 4.5 1.4 1.6 2.9 3.2 4.6 4.7"/>'),
      ...(said.text === '' ? [] : [say('range', said.text, first + DOT + said.long / 2, middle + 4.5, { as: `${hue}-i`, weight: 500, middle: true })]),
      button('older', end - DOT, last < total, '<path d="M10.2 7.4c1.6 1.4 3.1 2.9 4.5 4.5-1.4 1.6-2.9 3.2-4.6 4.7"/>'),
    ],
    spots: [...(from > 0 ? [spot('newer', first)] : []), ...(last < total ? [spot('older', end - DOT)] : [])],
  }
}

/* The heading of a card whose list has pages, with how many there are where it hasn't. `other`
   is the card that shares its place, as a pill to switch to it: its icon alone where the pane is
   too narrow for its name. */
function heading(name: keyof typeof ICONS, hue: Paper, title: string, page: Page, total: number, aside: string, width: number, other?: string) {
  const after = PAD + 27 + measure(title, 15, 600) + 10
  const isPaged = page.isDrawn === true && total > page.size
  const full = other === undefined ? 0 : measure(other, 13, 500) + 24
  const isNamed = after + full + 8 <= width - PAD - (isPaged ? 2 * DOT + 6 : 0)
  const long = isNamed ? full : 36
  const turn = turner(hue, page, total, after + (other === undefined ? 0 : long + 8), width, 23)
  const asideEnd = after + measure(aside, 13, 500)
  const turnStart = Math.min(width, ...turn.marks.length === 0 ? [] : [width - PAD - 2 * DOT - measure(`${total}–${total} of ${total}`, 13, 500) - 18])

  return {
    marks: [
      ...head(name, hue, title, width, isPaged || other !== undefined ? '' : aside),
      ...(isPaged && other === undefined && aside !== String(total) && asideEnd < turnStart ? [say('aside', aside, after, 28, { as: `${hue}-i` })] : []),
      ...(other === undefined
        ? []
        : [
            shape('side', 'rect', { x: after, y: 11, width: long, height: DOT, rx: DOT / 2 }, `class="${hue}-p"`),
            isNamed
              ? say('side-name', other, after + long / 2, 27.5, { as: `${hue}-i`, weight: 500, middle: true })
              : group('side-icon', after + 9, 14, [icon(name === 'agent' ? 'pencil' : 'agent', hue, 0, 0, 18)]),
          ]),
      ...turn.marks,
    ],
    spots: [...(other === undefined ? [] : [{ key: 'side', label: other, x: after, y: 23 - SPOT / 2, width: long } as const]), ...turn.spots],
  }
}

export function stack(cards: readonly Card[], width: number): Scene & { spots: readonly Spot[] } {
  let y = 0
  const spots: Spot[] = []
  const placed = cards.map(({ key, height, marks, spots: own = [] }) => {
    const at = y
    spots.push(...own.map(spot => ({ ...spot, y: spot.y + at })))
    y += height + GAP

    return group(key, 0, at, marks, { width, height, rx: ROUND })
  })

  return { width, height: Math.max(0, y - GAP), root: group('all', 0, 0, placed), alt: cards.map(card => card.alt).join('\n'), spots }
}

const PARTS: readonly Hue[] = ['sky', 'pink', 'gold', 'mint', 'rose', 'teal']
const TALL = 44

export function contextCard(usage: Usage, history: readonly number[], width: number): Card {
  const percent = usage.percent ?? 0
  const isFull = percent >= NEARLY_FULL
  const all = usage.parts.filter(part => part.tokens > 0).sort((a, b) => b.tokens - a.tokens)
  const rest = all.slice(PARTS.length - 1)
  const parts = [
    ...all.slice(0, PARTS.length - 1),
    ...(rest.length > 0 ? [{ name: 'Everything else', tokens: rest.reduce((sum, part) => sum + part.tokens, 0) }] : []),
  ]
  const total = parts.reduce((sum, part) => sum + part.tokens, 0)

  // The ring: what is used, shared out among its parts.
  const [cx, cy, radius] = [PAD + 58, 106, 48]
  const around = 2 * Math.PI * radius
  const inked = (Math.min(100, percent) / 100) * around
  let from = 0
  const arc = (index: number, stroke: string, length: number) => {
    const drawn = shape(
      `arc-${index}`,
      'circle',
      { stroke, 'stroke-dasharray': `${Math.max(1, length - 2).toFixed(1)} ${around.toFixed(1)}`, 'stroke-dashoffset': -from },
      `cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke-width="18" transform="rotate(-90 ${cx} ${cy})"`,
    )
    from += length

    return drawn
  }
  const arcs =
    total === 0
      ? [arc(0, zone(percent), inked)]
      : parts.map((part, index) => arc(index, HUES[PARTS[index] ?? 'sky'], (part.tokens / total) * inked))

  const left = PAD + 136
  const legend = parts.map((part, index) =>
    group(`part-${index}`, left, 106 - (parts.length * 21) / 2 + index * 21, [
      shape('dot', 'circle', { cx: 5, cy: 10, r: 5 }, `fill="${HUES[PARTS[index] ?? 'sky']}"`),
      say('name', part.name, 17, 14.5, { room: width - PAD - left - 17 - 42 }),
      say('tokens', tokens(part.tokens), width - PAD - left, 14.5, { as: 'm', end: true }),
    ]),
  )

  /* One bar a turn, as tall as the context was full next to the fullest turn shown, in
     the colour of its zone. They narrow together as more turns have to fit. */
  const room = width - 2 * PAD
  const count = Math.min(history.length, Math.floor((room + 4) / 12))
  const first = history.length - count
  const peak = Math.max(1, ...history.slice(first))
  const slot = Math.min(24, (room + 4) / Math.max(1, count))
  const foot = 246
  const turns =
    count < 2
      ? []
      : [
          say('turns', 'Turn by turn', PAD, 190, { as: 'sky-i', weight: 500 }),
          say('peak', `Peak ${Math.round(peak)}%`, width - PAD, 190, { as: 'sky-i', end: true }),
          ...history.slice(first).map((value, index) => {
            const height = Math.max(8, (value / peak) * TALL)
            const long = slot - 4

            return shape(
              `turn-${first + index}`,
              'rect',
              { x: PAD + index * slot, y: foot - height, width: long, height, rx: Math.min(6, long / 2, height / 2), fill: zone(value) },
              '',
              { y: foot, height: 0 },
            )
          }),
        ]
  const base = count < 2 ? 180 : foot + PAD
  const advice = isFull
    ? [
        say('advice', 'Nearly full. Run /compact to make room,', PAD, base + 6, { as: 'down', weight: 500 }),
        say('advice-2', 'or start a new session.', PAD, base + 24, { as: 'down', weight: 500 }),
      ]
    : []
  const height = isFull ? base + 40 : base
  const amount = usage.tokens === undefined ? '' : `${tokens(usage.tokens)} of ${tokens(usage.window)}`

  return {
    key: 'context',
    height,
    marks: [
      paper('sky', 0, width, height),
      ...head('gauge', 'sky', 'Context', width, amount),
      plain('track', `<circle class="sky-p" cx="${cx}" cy="${cy}" r="${radius + 9}"/><circle class="sky-b" cx="${cx}" cy="${cy}" r="${radius - 9}"/>`),
      ...arcs,
      say('percent', `${percent}%`, cx, cy + 8, { size: 23, weight: 600, middle: true }),
      ...legend,
      ...turns,
      ...advice,
    ],
    alt:
      `Context: ${percent}% used${amount === '' ? '' : `, ${amount} tokens`}. ` +
      parts.map(part => `${part.name} ${tokens(part.tokens)}`).join(', ') +
      (isFull ? '. Nearly full. Run /compact to make room, or start a new session.' : ''),
  }
}

export function tilesCard(usage: Usage, now: number, width: number): Card {
  const half = (width - 10) / 2
  const start = moment(usage.startedAt, now).split(', ')
  const time = start.at(-1) ?? ''
  const day = start.length > 1 ? (start[0] ?? '') : 'Today'
  const cost = usage.usd === undefined ? undefined : `US$${usage.usd.toFixed(2)}`

  return {
    key: 'tiles',
    height: 108,
    marks: [
      paper('pink', 0, cost === undefined ? width : half, 108),
      icon('clock', 'pink', PAD - 1, 13),
      say('started', 'Started', PAD + 25, 28, { weight: 600, as: 'pink-i' }),
      say('time', time, PAD, 68, { size: 26, weight: 600 }),
      say('day', day, PAD, 91, { as: 'pink-i' }),
      ...(cost === undefined
        ? []
        : [
            group('cost', half + 10, 0, [
              paper('gold', 0, half, 108),
              icon('database', 'gold', PAD - 1, 13),
              say('title', 'Cost', PAD + 25, 28, { weight: 600, as: 'gold-i' }),
              say('usd', cost, PAD, 68, { size: cost.length > 8 ? 20 : 26, weight: 600 }),
              say('note', 'Estimate', PAD, 91, { as: 'gold-i', room: half - 2 * PAD }),
            ]),
          ]),
    ],
    alt: `Started ${day === 'Today' ? 'today' : day}, ${time}.${cost === undefined ? '' : ` Estimated cost ${cost}.`}`,
  }
}

export function limitsCard(usage: Usage, now: number, width: number): Card {
  const each = 76
  const long = width - 2 * PAD
  const height = 44 + usage.limits.length * each
  const told = usage.limits.map(limit => ({
    limit,
    name: limitName(limit.kind),
    used: `${Math.round(limit.percent)}%`,
    note: [limit.percent >= NEARLY_FULL && 'Nearly used up', limitReset(limit, now)].filter(Boolean).join('. '),
  }))

  return {
    key: 'limits',
    height,
    marks: [
      paper('mint', 0, width, height),
      ...head('calendar', 'mint', 'Limits', width),
      ...told.map(({ limit, name, used, note }, index) =>
        group(`limit-${limit.kind}`, PAD, 44 + index * each, [
          say('name', name, 0, 18, { weight: 500 }),
          say('used', used, long, 18, { size: 20, weight: 600, end: true }),
          // How much is used: one thick bar in the flat colour of its zone.
          shape('track', 'rect', { x: 0, y: 29, width: long, height: 14, rx: 7 }, 'class="mint-p"'),
          shape('bar', 'rect', { x: 0, y: 29, width: Math.max(14, (Math.min(100, Math.max(0, limit.percent)) / 100) * long), height: 14, rx: 7, fill: zone(limit.percent) }),
          say('note', note, 0, 61, { as: limit.percent >= NEARLY_FULL ? 'down' : 'm' }),
        ]),
      ),
    ],
    alt: told.map(({ name, used, note }) => `${name}: ${used} used. ${note}`).join('. '),
  }
}

// `shown` is how many of the latest calls to list.
// A card is as tall on a last page with fewer rows as on a full one.
export function activityCard(activity: Activity, page: Page, width: number): Card {
  const { from, size } = page
  const counts = Object.entries(activity.counts).sort((a, b) => b[1] - a[1])
  const total = counts.reduce((sum, [, count]) => sum + count, 0)
  const across = Math.floor((width - 2 * PAD + 4) / 16)

  /* One disc a call, in the order they ran, and a ring for one that failed. A call keeps
     its column for good: once four rows are full they all move up one. */
  const rows = Math.ceil(total / across)
  const above = Math.max(0, rows - 4)
  const oldest = total - activity.recent.length
  const discs = activity.recent.flatMap(({ tool, isError }, index) => {
    const nth = oldest + index
    const row = Math.floor(nth / across) - above

    if (row < 0) {
      return []
    }

    const color = HUES[hueOf(tool)]
    const at = { cx: PAD + 6 + (nth % across) * 16, cy: 54 + row * 16 }

    return [
      isError
        ? shape(`call-${nth}`, 'circle', { ...at, r: 4.75 }, `fill="none" stroke="${color}" stroke-width="2.5"`)
        : shape(`call-${nth}`, 'circle', { ...at, r: 6 }, `fill="${color}"`),
    ]
  })

  let [x, y] = [PAD, 54 + (rows - above) * 16]
  const pills = counts.slice(0, 8).map(([tool, count]) => {
    const name = measure(tool, 13) > 130 ? 130 : measure(tool, 13)
    const long = 25 + name + 6 + measure(String(count), 13, 400) + 13

    if (x > PAD && x + long > width - PAD) {
      ;[x, y] = [PAD, y + 34]
    }

    const drawn = group(`tool-${tool}`, x, y, [
      shape('pill', 'rect', { x: 0, y: 0, width: long, height: 28, rx: 14 }, 'class="n-p"'),
      shape('dot', 'circle', { cx: 14, cy: 14, r: 5 }, `fill="${HUES[hueOf(tool)]}"`),
      say('name', tool, 25, 18.5, { weight: 500, room: 130 }),
      say('count', String(count), long - 13, 18.5, { as: 'm', end: true }),
    ])
    x += long + 6

    return drawn
  })

  // The latest calls, newest first. A call is keyed by its number, so the list moves down for a new one.
  const top = y + 28 + 24
  const end = width - 2 * PAD
  const log = activity.recent
    .map((call, index) => ({ ...call, nth: oldest + index }))
    .reverse()
    .slice(from, from + size)
  const title = from > 0 ? 'Earlier' : 'Latest'
  const turn = turner('n', page, activity.recent.length, PAD + 60, width, top - 4.5)
  const latest = log.map(({ tool, isError, at, note, nth }, index) => {
    const color = HUES[hueOf(tool)]
    const time = `${isError ? 'Failed ' : ''}${clock(at)}`
    const name = Math.min(120, measure(tool, 13, 500))

    return group(`log-${nth}`, PAD, top + 12 + index * PITCH.calls, [
      isError
        ? shape('dot', 'circle', { cx: 6, cy: 10, r: 3.9 }, `fill="none" stroke="${color}" stroke-width="2.2"`)
        : shape('dot', 'circle', { cx: 6, cy: 10, r: 5 }, `fill="${color}"`),
      say('name', tool, 19, 14.5, { weight: 500, room: 120 }),
      say('note', note, 19 + name + 8, 14.5, { as: 'm', room: end - 19 - name - 8 - measure(time, 13, 400) - 12 }),
      say('time', time, end, 14.5, { as: isError ? 'down' : 'm', end: true }),
    ])
  })
  const height = total === 0 ? 72 : top + 12 + Math.min(size, activity.recent.length) * PITCH.calls + 10

  return {
    key: 'activity',
    height,
    marks: [
      paper('n', 0, width, height),
      ...head('list', 'n', 'Activity', width, total === 0 ? '' : `${total} ${total === 1 ? 'call' : 'calls'}`),
      ...(total === 0 ? [say('none', 'No tools used yet', PAD, 54, { as: 'm' })] : [...discs, ...pills, say('latest', title, PAD, top, { as: 'n-i', weight: 500 }), ...latest, ...turn.marks]),
    ],
    spots: turn.spots,
    alt: total === 0 ? 'Activity: no tools used yet' : `Activity: ${counts.map(([tool, count]) => `${tool} ${count}`).join(', ')}. ${title}: ${log.map(({ tool, isError, at, note }) => `${[tool, note].filter(Boolean).join(', ')}, ${isError ? 'failed ' : ''}${clock(at)}`).join('. ')}`,
  }
}

// Mint and rose are left out: on a ring they mean finished and failed.
const RUNNING: readonly Hue[] = ['sky', 'gold', 'paleBlue', 'teal']

/* Where a subagent stands, as a ring: open, with a dot, in its own colour while it runs,
   and closed around a tick, a cross or a square once it finished, failed or was stopped. */
function ring({ nth, endedAt, ending = 'finished' }: Helper): Mark {
  const circle = (more: string) => `<circle cx="16" cy="17" r="12.5" stroke-width="4" ${more}/>`
  const color = HUES[RUNNING[nth % RUNNING.length] ?? 'sky']
  const drawn =
    endedAt === undefined
      ? `<g stroke="${color}">${circle('opacity=".3"')}<path d="M16 4.5A12.5 12.5 0 0 1 26.8 23.3" stroke-width="4"/><circle cx="16" cy="17" r="3.5" fill="${color}" stroke="none"/></g>`
      : {
          finished: `<g stroke="${HUES.mint}">${circle('')}<path d="M11.5 17.3l3.1 3 5.9-6.3" stroke-width="2.8"/></g>`,
          failed: `<g stroke="${HUES.rose}">${circle('')}<path d="M12.5 13.5l7 7M19.5 13.5l-7 7" stroke-width="2.8"/></g>`,
          stopped: `<g stroke="#8a867e">${circle('')}<rect x="12.5" y="13.5" width="7" height="7" rx="1.5" fill="#8a867e" stroke="none"/></g>`,
        }[ending]

  return plain('ring', `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${drawn}</g>`)
}

/* `helpers` are the ones to draw, running ones first, and `counts` how many there are of each.
   One that ends keeps its key, so it slides down to its place under Earlier. */
export function helpersCard(helpers: readonly Helper[], counts: { running: number; past: number }, page: Page, width: number, other?: string): Card {
  const running = helpers.filter(({ endedAt }) => endedAt === undefined)
  const past = helpers.filter(({ endedAt }) => endedAt !== undefined)
  const total = counts.running + counts.past
  const room = width - 2 * PAD - 42
  const isBare = helpers.length === 0
  const under = 44 + running.length * PITCH.helpers
  const from = under + (past.length === 0 ? 0 : running.length === 0 ? 24 : 30)
  const full = 44 + Math.min(page.size, total) * PITCH.helpers + (counts.past === 0 ? 0 : counts.running === 0 ? 24 : 30) + 6
  const height = isBare ? 72 : full
  const top = heading('agent', 'pink', 'Subagents', page, total, isBare ? '' : counts.running === 0 ? 'None running' : `${counts.running} running`, width, other)
  const told = [...running, ...past].map(helper => ({ helper, about: `${helper.type}, ${helperState(helper)}` }))

  return {
    key: 'helpers',
    height,
    marks: [
      paper('pink', 0, width, height),
      ...top.marks,
      ...(isBare ? [say('none', 'None yet', PAD, 54, { as: 'm' })] : []),
      ...(past.length === 0
        ? []
        : [
            say('earlier', 'Earlier', PAD, from - 10, { as: 'pink-i', weight: 500 }),
            say('earlier-count', String(counts.past), width - PAD, from - 10, { as: 'pink-i', end: true }),
          ]),
      ...told.map(({ helper, about }, index) =>
        group(`helper-${helper.id}`, PAD, index < running.length ? 44 + index * PITCH.helpers : from + (index - running.length) * PITCH.helpers, [
          ring(helper),
          say('task', helper.description, 42, 15, { size: 14, weight: 500, room }),
          say('type', about, 42, 32, { as: helper.ending === 'failed' ? 'down' : 'm', room }),
        ]),
      ),
    ],
    spots: top.spots,
    alt: isBare
      ? 'Subagents: none yet'
      : `Subagents: ${counts.running === 0 ? 'none' : counts.running} running, ${counts.past} earlier. ${told.map(({ helper, about }) => `${helper.description}, ${about}`).join('. ')}`,
  }
}

export function filesCard(files: readonly ChangedFile[], total: number, page: Page, width: number, other?: string): Card {
  const height = files.length === 0 ? 72 : 44 + Math.min(page.size, total) * PITCH.files + 4
  const top = heading('pencil', 'sky', 'Files changed', page, total, total === 0 ? '' : String(total), width, other)
  const end = width - 2 * PAD
  const room = end - 100 - 42
  const rows = files.map(file => {
    const { name, folder } = splitPath(file.path)
    const ending = name.includes('.') ? (name.split('.').at(-1) ?? '').toLowerCase() : ''

    return { file, name, kind: fileKind(name), hue: hueOf(ending), folder: [file.isGone ? 'Deleted' : file.isNew && 'New', folder].filter(Boolean).join(', in ') }
  })

  return {
    key: 'files',
    height,
    marks: [
      paper('sky', 0, width, height),
      ...top.marks,
      ...(files.length === 0 ? [say('none', 'No files changed yet', PAD, 54, { as: 'm' })] : []),
      // The file changed last goes to the top, and is drawn last to slide over the others.
      ...rows.map(({ file, name, kind, hue, folder }, index) => {
        const changed = file.added + file.removed
        // Five blocks, shared out between what was added and what was taken away.
        const green = changed === 0 ? 0 : Math.round((file.added / changed) * 5)
        const removed = `−${file.removed}`

        return group(`file-${file.path}`, PAD, 44 + index * PITCH.files, [
          plain('tag', `<rect class="sky-b" x="-6" y="-3" width="${end + 12}" height="43"/><rect class="${hue}-p" x="0" y="2" width="32" height="32" rx="10"/>`),
          plain('kind', `<svg class="${hue}-i" x="6" y="8" width="20" height="20" viewBox="0 0 24 24" style="fill:none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${FILES[kind]}</svg>`),
          say('name', name, 42, 15, { size: 14, weight: 500, room }),
          say('folder', folder, 42, 32, { as: 'm', room }),
          // One whose lines weren't counted, such as an image, is listed without figures.
          ...(changed === 0
            ? []
            : [
                say('removed', removed, end, 15, { as: 'down', weight: 600, end: true }),
                say('added', `+${file.added}`, end - measure(removed, 13, 600) - 8, 15, { as: 'up', weight: 600, end: true }),
              ]),
          ...Array.from({ length: 5 }, (_, block) =>
            shape(`block-${block}`, 'rect', { fill: changed === 0 ? '#a7a49e' : block < green ? HUES.mint : HUES.rose }, `x="${end - 58 + block * 12}" y="24" width="10" height="7" rx="3.5"`),
          ),
        ])
      }).reverse(),
    ],
    spots: top.spots,
    alt:
      files.length === 0
        ? 'Files changed: none yet'
        : `Files changed: ${total}. ${rows.map(({ file, name, folder }) => `${name}, ${folder}: ${file.added} added, ${file.removed} removed`).join('. ')}`,
  }
}
