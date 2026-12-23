/* The dashboard's cards. Each is laid out in points from its own top left, and `stack`
   sets them one under another in one picture, so that when a card grows the ones below
   can slide. A card with a button under it is the last of its picture. `width` is the pane's, and the surface scales the picture down if that is
   ever too wide. */
import type { Activity, ChangedFile, Helper, Usage } from '../types'
import { ICONS } from './icons'
import { type Hue, HUES, hueOf, NIGHT, shades, zone } from './palette'
import { group, type Mark, measure, plain, say, type Scene, shape } from './scene'
import { clock, helperState, limitName, limitReset, moment, splitPath, tokens } from './words'

export type Card = { key: string; height: number; marks: readonly Mark[]; alt: string }

const PAD = 16
const GAP = 6
const ROUND = 20
const NEARLY_FULL = 90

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

const icon = (name: keyof typeof ICONS, hue: Paper, x: number, y: number) =>
  plain(
    `icon-${name}`,
    `<svg class="${hue}-i" x="${x}" y="${y}" width="20" height="20" viewBox="0 0 24 24" style="fill:none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`,
  )

const paper = (hue: Paper, x: number, width: number, height: number) =>
  shape(`paper-${hue}`, 'rect', { x, y: 0, width, height, rx: ROUND }, `class="${hue}-b"`)

const head = (name: keyof typeof ICONS, hue: Paper, title: string, width: number, aside = ''): Mark[] => [
  icon(name, hue, PAD - 1, 13),
  say('title', title, PAD + 27, 28, { size: 15, weight: 600, as: `${hue}-i` }),
  ...(aside === '' ? [] : [say('aside', aside, width - PAD, 28, { as: `${hue}-i`, weight: 500, end: true })]),
]

export function stack(cards: readonly Card[], width: number): Scene {
  let y = 0
  const placed = cards.map(({ key, height, marks }) => {
    const at = y
    y += height + GAP

    return group(key, 0, at, marks, { width, height, rx: ROUND })
  })

  return { width, height: Math.max(0, y - GAP), root: group('all', 0, 0, placed), alt: cards.map(card => card.alt).join('\n') }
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
export function activityCard(activity: Activity, shown: number, width: number): Card {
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
    .slice(-shown)
    .reverse()
  const latest = log.map(({ tool, isError, at, note, nth }, index) => {
    const color = HUES[hueOf(tool)]
    const time = `${isError ? 'Failed ' : ''}${clock(at)}`
    const name = Math.min(120, measure(tool, 13, 500))

    return group(`log-${nth}`, PAD, top + 8 + index * 24, [
      isError
        ? shape('dot', 'circle', { cx: 6, cy: 10, r: 3.9 }, `fill="none" stroke="${color}" stroke-width="2.2"`)
        : shape('dot', 'circle', { cx: 6, cy: 10, r: 5 }, `fill="${color}"`),
      say('name', tool, 19, 14.5, { weight: 500, room: 120 }),
      say('note', note, 19 + name + 8, 14.5, { as: 'm', room: end - 19 - name - 8 - measure(time, 13, 400) - 12 }),
      say('time', time, end, 14.5, { as: isError ? 'down' : 'm', end: true }),
    ])
  })
  const height = total === 0 ? 72 : top + 8 + log.length * 24 + 10

  return {
    key: 'activity',
    height,
    marks: [
      paper('n', 0, width, height),
      ...head('list', 'n', 'Activity', width, total === 0 ? '' : `${total} ${total === 1 ? 'call' : 'calls'}`),
      ...(total === 0 ? [say('none', 'No tools used yet', PAD, 54, { as: 'm' })] : [...discs, ...pills, say('latest', 'Latest', PAD, top, { as: 'n-i', weight: 500 }), ...latest]),
    ],
    alt: total === 0 ? 'Activity: no tools used yet' : `Activity: ${counts.map(([tool, count]) => `${tool} ${count}`).join(', ')}. Latest: ${log.map(({ tool, isError, at, note }) => `${[tool, note].filter(Boolean).join(', ')}, ${isError ? 'failed ' : ''}${clock(at)}`).join('. ')}`,
  }
}

type Mood = 'awake' | 'asleep' | 'upset'

/* A subagent's face, 32 points across: a round sprout, awake while it runs, asleep once
   it's done, and upset if it failed. One that has ended is paler. */
function face(hue: Hue, mood: Mood): Mark {
  const line = `fill="none" stroke="${NIGHT}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"`
  const leaf = hue === 'mint' ? HUES.teal : HUES.mint
  const eyes = {
    awake: `<circle cx="11" cy="19.5" r="1.7" fill="${NIGHT}"/><circle cx="21" cy="19.5" r="1.7" fill="${NIGHT}"/><path d="M14 22.2c1.2 1.3 2.8 1.3 4 0" ${line}/>`,
    asleep: `<path d="M9 19.2c1.1 1.4 2.9 1.4 4 0M19 19.2c1.1 1.4 2.9 1.4 4 0" ${line}/><circle cx="16" cy="23" r="1.1" fill="${NIGHT}"/>`,
    upset: `<path d="M9.4 18l2.8 1.7-2.8 1.7M22.6 18l-2.8 1.7 2.8 1.7M14 24.2c1.2-1.3 2.8-1.3 4 0" ${line}/>`,
  }[mood]

  return plain(
    'face',
    `<g${mood === 'awake' ? '' : ' opacity=".6"'}><path d="M16 9.5c0-1.8.1-3 0-4.6" fill="none" stroke="${leaf}" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M16 6C15.4 2.6 12.6 1 8.9 1.6 9.5 5 12.3 6.7 16 6zM16 6c.6-3.4 3.4-5 7.1-4.4C22.5 5 19.7 6.7 16 6z" fill="${leaf}"/>` +
      `<path d="M16 8.5C7.5 8.5 1.5 13 1.5 20S7.5 31 16 31s14.5-4 14.5-11S24.5 8.5 16 8.5z" fill="${HUES[hue]}"/>` +
      `<ellipse cx="7.4" cy="23" rx="2.3" ry="1.5" fill="#fff" opacity=".45"/><ellipse cx="24.6" cy="23" rx="2.3" ry="1.5" fill="#fff" opacity=".45"/>${eyes}</g>`,
  )
}

/* `running` and `past` are the ones to draw, and `counts` how many there are of each.
   One that ends keeps its key, so it slides down to its place under Earlier. */
export function helpersCard(running: readonly Helper[], past: readonly Helper[], counts: { running: number; past: number }, width: number): Card {
  const hues: readonly Hue[] = ['sky', 'gold', 'mint', 'teal', 'rose']
  const room = width - 2 * PAD - 42
  const isBare = running.length + past.length === 0
  const under = 44 + running.length * 44
  const from = under + (past.length === 0 ? 0 : running.length === 0 ? 24 : 30)
  const height = isBare ? 72 : from + past.length * 44 + 6
  const told = [...running, ...past].map(helper => ({ helper, about: `${helper.type}, ${helperState(helper)}` }))

  return {
    key: 'helpers',
    height,
    marks: [
      paper('pink', 0, width, height),
      ...head('sprout', 'pink', 'Subagents', width, isBare ? '' : counts.running === 0 ? 'None running' : `${counts.running} running`),
      ...(isBare ? [say('none', 'None yet', PAD, 54, { as: 'm' })] : []),
      ...(past.length === 0
        ? []
        : [
            say('earlier', 'Earlier', PAD, from - 10, { as: 'pink-i', weight: 500 }),
            say('earlier-count', String(counts.past), width - PAD, from - 10, { as: 'pink-i', end: true }),
          ]),
      ...told.map(({ helper, about }, index) =>
        group(`helper-${helper.id}`, PAD, index < running.length ? 44 + index * 44 : from + (index - running.length) * 44, [
          face(hues[helper.nth % hues.length] ?? 'sky', helper.endedAt === undefined ? 'awake' : helper.ending === 'failed' ? 'upset' : 'asleep'),
          say('task', helper.description, 42, 15, { size: 14, weight: 500, room }),
          say('type', about, 42, 32, { as: helper.ending === 'failed' ? 'down' : 'm', room }),
        ]),
      ),
    ],
    alt: isBare
      ? 'Subagents: none yet'
      : `Subagents: ${counts.running === 0 ? 'none' : counts.running} running, ${counts.past} earlier. ${told.map(({ helper, about }) => `${helper.description}, ${about}`).join('. ')}`,
  }
}

export function filesCard(files: readonly ChangedFile[], total: number, width: number): Card {
  const height = files.length === 0 ? 72 : 44 + files.length * 46 + 4
  const end = width - 2 * PAD
  const room = end - 100 - 42
  const rows = files.map(file => {
    const { name, folder } = splitPath(file.path)
    const ending = name.includes('.') ? (name.split('.').at(-1) ?? '') : ''

    return { file, name, ending, hue: hueOf(ending), folder: [file.isGone ? 'Deleted' : file.isNew && 'New', folder].filter(Boolean).join(', in ') }
  })

  return {
    key: 'files',
    height,
    marks: [
      paper('sky', 0, width, height),
      ...head('pencil', 'sky', 'Files changed', width, total === 0 ? '' : String(total)),
      ...(files.length === 0 ? [say('none', 'No files changed yet', PAD, 54, { as: 'm' })] : []),
      // The file changed last goes to the top, and is drawn last to slide over the others.
      ...rows.map(({ file, name, ending, hue, folder }, index) => {
        const changed = file.added + file.removed
        // Five blocks, shared out between what was added and what was taken away.
        const green = changed === 0 ? 0 : Math.round((file.added / changed) * 5)
        const removed = `−${file.removed}`

        return group(`file-${file.path}`, PAD, 44 + index * 46, [
          plain('tag', `<rect class="sky-b" x="-6" y="-3" width="${end + 12}" height="43"/><rect class="${hue}-p" x="0" y="2" width="32" height="32" rx="10"/>`),
          say('ending', ending === '' ? 'file' : ending, 16, 22, { size: 11, weight: 600, as: `${hue}-i`, middle: true, room: 28 }),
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
    alt:
      files.length === 0
        ? 'Files changed: none yet'
        : `Files changed: ${total}. ${rows.map(({ file, name, folder }) => `${name}, ${folder}: ${file.added} added, ${file.removed} removed`).join('. ')}`,
  }
}
