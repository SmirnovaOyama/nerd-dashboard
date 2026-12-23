import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On, RenderSurface } from 'claude-code'

import { contextCard } from './cards'
import { HUES, hueOf, zone } from './palette'
import { limitName, limitReset, splitPath, tokens, toolName } from './words'

const DRAWN = ['desktop', 'mobile'] as const
const WRITTEN = ['terminal', 'vscode'] as const
const NOW = new Date(2026, 11, 23, 12, 0).getTime()

const PANE = {
  plugin: 'oyama-dashboard',
  component: 'Pane',
  requestId: 'oyama-dashboard',
  props: {
    title: 'Session',
    isFocused: false,
    bodyColumns: 44,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const READING = {
  startedAt: NOW - 3_600_000,
  context: {
    tokens: 86_000,
    window: 200_000,
    percent: 43,
    breakdown: {
      categories: [
        { name: 'Messages', tokens: 41_000, kind: 'used' },
        { name: 'System tools', tokens: 18_000, kind: 'used' },
        { name: 'Free space', tokens: 114_000, kind: 'free' },
      ],
    },
  },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 61.6, resetsAt: new Date(2026, 11, 23, 14, 20).toISOString() },
    { kind: 'seven_day', percentUsed: 94, resetsAt: new Date(2026, 11, 26, 9, 0).toISOString() },
  ],
  cost: { usd: 1.236 },
}

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

const agent = (id: string, status: 'running' | 'completed') =>
  ({ id, status, description: `Task ${id}`, type: 'Explore', startTime: NOW, taskStatus: status }) as never

// Each hook here stands for the engine beneath the mod.
function engine(on: On, reading: () => object = () => READING, agents: () => never[] = () => []) {
  const clock = mock.clock(on, { now: NOW })
  on('command.register', () => ({ value: { command: 'oyama' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.usage', () => ({ value: reading() as never }))
  on('agent.list', () => ({ value: agents() }))
  on('tool.call', { tool: 'Bash' }, (_, e) => ({ result: {}, ...(e.command === 'false' && { isError: true }) }) as never)
  on('tool.call', { tool: 'Edit' }, (_, e) =>
    e.file_path.endsWith('refused.ts')
      ? { deny: 'no' }
      : ({
          result: {
            filePath: e.file_path,
            structuredPatch: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: [' same', '-old', '+new', '+more'] }],
          },
          ...(e.file_path.endsWith('failed.ts') && { isError: true }),
        } as never),
  )
  on('tool.call', { tool: 'Write' }, (_, e) => ({
    result: { type: 'create', filePath: e.file_path, content: e.content, structuredPatch: [] } as never,
  }))

  return clock
}

type Kit = Parameters<TestBody>[0]

// Everything a surface says, in one string: the words of its texts, or what its drawings say.
async function said($: Kit, surface: RenderSurface) {
  const ui = await $.ui.mount({ ...PANE, surface })
  const drawings = await ui.findAll({ type: 'Svg' })
  const texts = await ui.findAll({ type: 'Text' })
  await ui.unmount()

  return {
    alts: drawings.map(({ props }) => String(props?.alt)).join('\n'),
    sources: drawings.map(({ props }) => String(props?.source)),
    texts: texts.map(({ text }) => text).join('\n'),
  }
}

// Typed by hand: with every connected tool in the types, working these out goes too deep.
type Run = (input: { tool: string; [field: string]: string }) => Promise<unknown>
const bash = ($: Kit, command: string) => ($.tool.call as unknown as Run)({ tool: 'Bash', command })
const write = ($: Kit, file_path: string, content = 'x\ny\n') => ($.tool.call as unknown as Run)({ tool: 'Write', file_path, content })
const edit = ($: Kit, file_path: string) => ($.tool.call as unknown as Run)({ tool: 'Edit', file_path, old_string: 'a', new_string: 'b' })

test('the figures are drawn, or written where nothing is drawn', async ($, on) => {
  engine(on)
  await $.session.start(START)

  for (const surface of DRAWN) {
    const { alts, sources } = await said($, surface)
    expect(sources.length).toBe(1)
    expect(alts).toContain('Context: 43% used, 86k of 200k tokens. Messages 41k, System tools 18k')
    expect(alts).toContain('Started today, 11:00. Estimated cost US$1.24.')
    expect(alts).toContain('5-hour limit: 62% used. Resets 14:20')
    expect(alts).toContain('Weekly limit: 94% used. Nearly used up. Resets Sat 26 Dec, 09:00')
    expect(alts).toContain('Activity: no tools used yet')
    expect(sources.join('')).not.toContain('not a bill')
  }

  for (const surface of WRITTEN) {
    const { sources, texts } = await said($, surface)
    expect(sources.length).toBe(0)
    expect(texts).toContain('86k of 200k')
    expect(texts).toContain('62%')
    expect(texts).toContain('No files changed yet')
  }
})

test('the look: matt colours, no gradient, glow or blur, and no terracotta', async ($, on) => {
  engine(on, undefined, () => [agent('one', 'running')])
  await $.session.start(START)
  await bash($, 'ls')
  await write($, '/a/b.ts')

  const all = (await said($, 'desktop')).sources.join('')
  expect(all).not.toMatch(/gradient|filter|blur|shadow/i)
  expect(all).not.toMatch(/#(ac573d|cc785c|d97757|df8f74|924833)/i)
  expect(Object.keys(HUES)).not.toContain('terracotta')
})

test('before the first reply there is no context card, and a full one says what to do', async ($, on) => {
  let reading: object = { startedAt: NOW, context: { window: 200_000 }, rateLimits: [] }
  const clock = engine(on, () => reading)
  await $.session.start(START)
  expect((await said($, 'desktop')).alts).not.toContain('Context')

  reading = { ...READING, context: { tokens: 184_000, window: 200_000, percent: 92 } }
  await $.command.run({ command: 'oyama', args: '' } as never)
  await clock.advance(1000)
  expect((await said($, 'desktop')).alts).toContain('Nearly full. Run /compact')
  expect((await said($, 'terminal')).texts).toContain('Nearly full. Run /compact')
})

test('calls are counted by tool, a failed one too, a refused one not', async ($, on) => {
  engine(on)
  await $.session.start(START)
  await bash($, 'ls')
  await bash($, 'false')
  await edit($, '/a/refused.ts')
  await write($, '/a/new.ts')

  expect((await said($, 'desktop')).alts).toContain('Activity: Bash 2, Write 1')
})

test('edits to one file are summed, and a failed or refused one is not a change', async ($, on) => {
  engine(on)
  await $.session.start(START)
  await edit($, '/a/src/lib/one.ts')
  await edit($, '/a/src/lib/one.ts')
  await edit($, '/a/refused.ts')
  await edit($, '/a/failed.ts')
  await write($, '/a/src/two.ts')

  const { alts } = await said($, 'desktop')
  expect(alts).toContain('Files changed: 2. two.ts, New, in a/src: 2 added, 0 removed. one.ts, src/lib: 4 added, 2 removed')
})

test('any file name or task can be drawn', async ($, on) => {
  const names = ['<script>alert(1)</script>.ts', 'a&b "c" \'d\'.md', 'href.css', 'javascript:x.js', 'onclick=y.html', 'url(#z).svg', '@import.css', '报告 最终版.pdf', '🌸.txt', 'no-ending', '<!-- x -->', ']]>.xml', '\ud800.ts']
  engine(on, undefined, () => names.map(name => ({ ...(agent('x', 'running') as object), description: name, type: name }) as never))
  await $.session.start(START)

  for (const name of names) {
    await write($, `/a/${name}`)
    const { sources } = await said($, 'desktop')
    expect(sources.length).toBe(1)
    expect(sources.join('')).not.toContain('<script')
  }
})

test('a long list opens and closes', async ($, on) => {
  engine(on)
  await $.session.start(START)

  for (let index = 1; index <= 8; index++) {
    await write($, `/a/f${index}.ts`)
  }

  for (const surface of [...DRAWN, ...WRITTEN]) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ key: 'files-more' }))?.text).toBe('Show 2 more')
    await ui.press({ key: 'files-more' })
    expect((await ui.find({ key: 'files-more' }))?.text).toBe('Show fewer')
    await ui.press({ key: 'files-more' })
    await ui.unmount()
  }
})

test('only running subagents are listed', async ($, on) => {
  engine(on, undefined, () => [agent('one', 'running'), agent('two', 'completed')])
  await $.session.start(START)

  const { alts } = await said($, 'desktop')
  expect(alts).toContain('Subagents: Task one, Explore, since 12:00')
  expect(alts).not.toContain('Task two')
})

test('a change eases from where it was, and then rests', async ($, on) => {
  let reading: object = READING
  const clock = engine(on, () => reading)
  await $.session.start(START)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const source = async () => String((await ui.find({ type: 'Svg' }))?.props?.source)
  expect(await source()).not.toContain('@keyframes')

  reading = { ...READING, context: { tokens: 97_000, window: 200_000, percent: 48 }, cost: { usd: 1.31 } }
  await $.command.run({ command: 'oyama', args: '' } as never)
  const moving = await source()
  expect(moving).toContain('@keyframes')
  expect(moving).toContain('prefers-reduced-motion')
  // 43% to 48%: the 4 stays, and the 3 rolls up through 4, 5, 6 and 7.
  expect(moving).toContain('4<tspan fill-opacity="0">8</tspan>%')

  // One that comes halfway waits its turn: the picture on screen isn't cut off.
  await clock.advance(200)
  await write($, '/a/late.ts')
  expect(await source()).toBe(moving)

  await clock.advance(2000)
  const still = await source()
  expect(still).toContain('late.ts')
  expect(still).not.toContain('@keyframes')
  expect(still).toContain('>48%<')
  await ui.unmount()
})

test('resizing the pane itself is not animated', async ($, on) => {
  engine(on)
  await $.session.start(START)

  for (const bodyColumns of [44, 52, 60]) {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns } })
    expect(String((await ui.find({ type: 'Svg' }))?.props?.source)).not.toContain('@keyframes')
    await ui.unmount()
  }
})

test('however much there is, one picture holds it', async ($, on) => {
  const clock = engine(on, undefined, () => Array.from({ length: 12 }, (_, nth) => agent(`${nth} ${'&'.repeat(80)}`, 'running')))
  await $.session.start(START)

  for (let nth = 0; nth < 90; nth++) {
    await write($, `/a/${'"'.repeat(60)}/${nth}${'&'.repeat(60)}.ts`)
  }

  await clock.advance(2000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const long = async () => String((await ui.find({ type: 'Svg' }))?.props?.source).length
  expect((await ui.find({ key: 'files-more' }))?.text).toBe('Show 54 more')

  for (const press of ['open', 'close']) {
    await ui.press({ key: 'files-more' })
    expect(await long(), press).toBeLessThan(131_072)
    await clock.advance(2000)
    expect(await long(), press).toBeLessThan(131_072)
  }

  await ui.unmount()
})

test('turns are bars that never flatten into ovals', () => {
  const usage = { startedAt: NOW, window: 200_000, percent: 14, parts: [], limits: [] }

  for (const turns of [[13, 14], [1, 90], Array.from({ length: 300 }, (_, nth) => nth % 90)]) {
    const card = contextCard(usage, turns, 385)
    const bars = card.marks.flatMap(mark => (mark.kind === 'shape' && mark.key.startsWith('turn-') ? [mark.at] : []))
    expect(bars.length).toBeGreaterThan(1)

    for (const { width, height, rx } of bars) {
      expect(Number(rx) * 2).toBeLessThanOrEqual(Math.min(Number(width), Number(height)))
    }
  }
})

test('the words and colours', () => {
  expect(tokens(940)).toBe('940')
  expect(tokens(86_400)).toBe('86k')
  expect(tokens(999_700)).toBe('1M')
  expect(limitName('seven_day_opus')).toBe('Seven day opus')
  expect(limitReset({ kind: 'five_hour', percent: 1, resetsAt: new Date(NOW - 1).toISOString() }, NOW)).toBe('Has reset since this reading')
  expect(splitPath('/a/b/c/d.ts')).toEqual({ name: 'd.ts', folder: 'b/c' })
  expect(toolName('Bash')).toBe('Bash')
  expect(toolName('mcp__Claude_Browser__navigate')).toBe('Claude Browser')
  expect(toolName('mcp__plugin_claude-platform_docs__get_doc')).toBe('Docs')
  expect(toolName('mcp__00000000-0000-4000-8000-000000000000__read')).toBe('Connector')
  expect([10, 30, 60, 90].map(zone)).toEqual([HUES.mint, HUES.sky, HUES.gold, HUES.rose])
  expect(hueOf('Bash')).toBe('sky')
  expect(hueOf('Anything')).toBe(hueOf('Anything'))
})
