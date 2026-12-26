import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On, RenderSurface } from 'claude-code'

import { contextCard, limitsCard } from './cards'
import { THINGS, worth } from './costs'
import { fileKind } from './icons'
import { bare, counted, readings } from './kana'
import { HUES, hueOf, zone } from './palette'
import { measure } from './scene'
import { langOf, SAID, TEXT } from './text'
import { callNote, helperState, lasted, limitName, limitReset, splitPath, tokens, toolName } from './words'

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
    scroll: { offset: 0, bodyRows: 200 },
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

// Long enough for a change to land, and not for the one after it.
const LANDING = 500

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

const agent = (id: string, status: 'running' | 'completed' | 'killed') =>
  ({ id, status, description: `Task ${id}`, type: 'Explore', startTime: NOW, taskStatus: status }) as never

// What a shell command changed, as the engine reports it: the diffs it can show, and every path beside them.
const hunk = (...lines: string[]) => [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines }]
const SHELL: Record<string, object> = {
  codemod: {
    files: [],
    moreFiles: 3,
    changedFiles: ['/a/src/one.ts', '/a/src/two.ts', '/a/logo.png'],
    changedLines: [{ added: 12, removed: 3 }, { added: 5, removed: 0 }, null],
    createdFiles: ['/a/src/two.ts'],
  },
  sed: { files: [{ filePath: '/a/src/one.ts', hunks: hunk('-old', '+new') }], moreFiles: 0, changedFiles: ['/a/src/one.ts'] },
  rm: { files: [{ filePath: '/a/src/two.ts', hunks: hunk('-x'), deleted: true }, { filePath: '/a/old.ts', hunks: hunk('-x', '-y'), deleted: true }], moreFiles: 0 },
}

// Each hook here stands for the engine beneath the mod.
function engine(on: On, reading: () => object = () => READING, agents: () => never[] = () => []) {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on)
  on('command.register', () => ({ value: { command: 'oyama' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.usage', () => ({ value: reading() as never }))
  on('agent.list', () => ({ value: agents() }))
  on('agent.spawn', (_, e) => (e.prompt === 'refused' ? { deny: 'no' } : { model: 'haiku', agentId: e.prompt }))
  on('classic.Stop', () => ({}))
  on('tool.call', { tool: 'Bash' }, (_, e) => (e.command === 'false' ? { result: 'Error: Exit code 1', isError: true } : { result: { ...(e.command in SHELL && { bashEditDiff: SHELL[e.command] }) } }) as never)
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

// The clear pictures that buttons are made of say nothing.
const isCard = ({ props }: { props?: Record<string, unknown> }) => props?.alt !== ''

// Everything a surface says, in one string: the words of its texts, or what its drawings say.
async function said($: Kit, surface: RenderSurface) {
  const ui = await $.ui.mount({ ...PANE, surface })
  const drawings = (await ui.findAll({ type: 'Svg' })).filter(isCard)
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
    expect(sources.length).toBe(3)
    expect(alts).toContain('Context: 43% used, 86k of 200k tokens. Messages 41k, System tools 18k')
    expect(alts).toContain('Started today, 11:00. Estimated cost US$1.24. Enough for ')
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

test('context is counted against where it is compacted, not the whole window', async ($, on) => {
  let limit = 400_000
  const context = (tokens: number) => ({ tokens, window: 1_000_000, percent: Math.round(tokens / 10_000) })
  const clock = engine(on, () => ({ ...READING, context: { ...context(269_600), breakdown: { categories: [], rawMaxTokens: limit } } }))
  await $.session.start(START)

  for (const tokens of [80_000, 269_600]) {
    await $.session.measure({ context: context(tokens), rateLimits: [], changed: ['context'] } as never)
  }

  const { alts, sources } = await said($, 'desktop')
  expect(alts).toContain('Context: 67% used, 270k of 400k tokens')
  expect(sources.join('')).toContain('Peak 67%')
  expect((await said($, 'terminal')).texts).toContain('270k of 400k')

  // Another limit moves the turns already drawn onto the new scale.
  limit = 1_000_000
  await $.command.run({ command: 'oyama', args: '' } as never)
  await clock.advance(2000)
  await said($, 'desktop')
  await clock.advance(2000)
  const wide = await said($, 'desktop')
  expect(wide.alts).toContain('Context: 27% used, 270k of 1M tokens')
  expect(wide.sources.join('')).toContain('Peak 27%')
})

test('calls are counted by tool, a failed one too, a refused one not', async ($, on) => {
  engine(on)
  await $.session.start(START)
  await bash($, 'ls')
  await bash($, 'false')
  await edit($, '/a/refused.ts')
  await write($, '/a/new.ts')

  expect((await said($, 'desktop')).alts).toContain('Activity: Bash 2, Write 1. Latest: Write, new.ts, 12:00. Bash, false, failed 12:00. Bash, ls, 12:00')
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
    expect(sources.length).toBe(3)
    expect(sources.join('')).not.toContain('<script')
  }
})

test('a long list turns its pages, and the first and last have one button', async ($, on) => {
  engine(on)
  await $.session.start(START)

  for (let index = 1; index <= 14; index++) {
    await write($, `/a/f${index}.ts`)
  }

  for (const surface of ['mobile', ...WRITTEN] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const about = async () => [...(await ui.findAll({ type: 'Text' })).map(({ text }) => text), ...(await ui.findAll({ type: 'Svg' })).map(({ props }) => String(props?.alt))].join('\n')
    expect(await ui.find({ key: 'files-newer' })).toBeUndefined()
    expect(await about()).toContain('1–6 of 14')
    await ui.press({ key: 'files-older' })
    expect(await about()).toContain('7–12 of 14')
    expect(await about()).toContain('f8.ts')
    expect(await about()).not.toContain('f9.ts,')
    await ui.press({ key: 'files-older' })
    expect(await about()).toContain('13–14 of 14')
    expect(await ui.find({ key: 'files-older' })).toBeUndefined()
    await ui.press({ key: 'files-newer' })
    await ui.press({ key: 'files-newer' })
    expect(await about()).toContain('1–6 of 14')
    await ui.unmount()
  }
})

test('files changed by a shell command are counted, shown or not', async ($, on) => {
  engine(on)
  await $.session.start(START)
  await bash($, 'ls')
  await bash($, 'false')
  expect((await said($, 'desktop')).alts).toContain('Files changed: none yet')

  await bash($, 'codemod')
  await bash($, 'sed')
  const { alts } = await said($, 'desktop')
  expect(alts).toContain('Files changed: 3. one.ts, a/src: 13 added, 4 removed. logo.png, a: 0 added, 0 removed. two.ts, New, in a/src: 5 added, 0 removed')

  // A file made and deleted again is gone from the list, and one that was there before is marked.
  await bash($, 'rm')
  const after = (await said($, 'terminal')).texts
  expect(after).not.toContain('two.ts')
  expect((await said($, 'mobile')).alts).toContain('Files changed: 3. old.ts, Deleted, in a: 0 added, 2 removed. one.ts')
})

test('a subagent that ends moves to the earlier ones, and wakes on a new turn', async ($, on) => {
  let agents = [agent('one', 'running'), agent('two', 'running'), agent('three', 'running')]
  const clock = engine(on, undefined, () => agents)
  await $.session.start(START)
  const turn = $.turn as unknown as Record<'start' | 'complete', (input: object) => Promise<unknown>>
  const end = (agentId: string, reason: string) => turn.complete({ agentId, reason, turnId: agentId, answer: '', durationMs: 1, isAborted: false })

  // The engine still lists both as running when their turns end.
  await clock.advance(240_000)
  await end('one', 'answer')
  await clock.advance(60_000)
  await end('two', 'error')
  const { alts } = await said($, 'desktop')
  expect(alts).toContain(
    'Subagents: 1 running, 2 earlier. Task three, Explore, since 12:00. Task two, Explore, failed 12:05 after 5 min. Task one, Explore, finished 12:04 after 4 min',
  )
  expect((await said($, 'terminal')).texts).toContain('finished 12:04 after 4 min')

  // One that was stopped has no turn of its own to end; the next turn to end finds it.
  agents = [agent('three', 'killed')]
  await turn.complete({ reason: 'answer', turnId: 'main', answer: '', durationMs: 1, isAborted: false })
  await clock.advance(2000)
  expect((await said($, 'desktop')).alts).toContain('Subagents: none running, 3 earlier. Task three, Explore, stopped 12:05 after 5 min')

  agents = [agent('one', 'running')]
  await turn.start({ agentId: 'one', text: '', turnId: 'again' })
  await clock.advance(2000)
  expect((await said($, 'desktop')).alts).toContain('Subagents: 1 running, 2 earlier. Task one, Explore, since 12:05')
})

test('the agents of a workflow are listed, though the engine never lists them', async ($, on) => {
  const clock = engine(on, undefined, () => [agent('own', 'running')])
  await $.session.start(START)
  const raise = $ as unknown as Record<'agent' | 'turn' | 'classic', Record<'spawn' | 'complete' | 'Stop', (input: object) => Promise<unknown>>>
  // The engine beneath takes the prompt for the id.
  const spawn = (id: string, more: object = { workflow: { runId: 'wf_1', agentIndex: 1 } }) =>
    raise.agent.spawn({ tool_use_id: 'w', prompt: id, description: `Draw ${id}`, subagentType: 'designer', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'opus', background: true, fork: false, ...more })
  const end = (input: object) => raise.turn.complete({ turnId: 'any', answer: '', durationMs: 1, isAborted: false, reason: 'answer', ...input })
  const stop = (...types: string[]) =>
    raise.classic.Stop({ hook_event_name: 'Stop', session_id: 's', transcript_path: '/t', cwd: '/', stop_hook_active: false, background_tasks: types.map(type => ({ id: type, type, status: 'running', description: '' })) })
  const alts = async () => {
    await clock.advance(2000)
    return (await said($, 'desktop')).alts
  }

  await spawn('a')
  await spawn('b')
  await spawn('refused')
  // One the Agent tool starts is on the engine's list already.
  await spawn('own', {})
  expect(await alts()).toContain('Subagents: 3 running, 0 earlier. Task own, Explore, since 12:00. Draw a, designer, since 12:00. Draw b, designer, since 12:00')

  // Another turn that ends finds neither on the engine's list, and they still run.
  await end({})
  expect(await alts()).toContain('Subagents: 3 running, 0 earlier')

  await clock.advance(240_000)
  await end({ agentId: 'a' })
  expect(await alts()).toContain('Subagents: 2 running, 1 earlier. Task own, Explore, since 12:00. Draw b, designer, since 12:00. Draw a, designer, finished 12:04 after 4 min')

  // One that is stopped says so. Should one ever end without a word, it's over once no workflow runs.
  await stop('shell', 'workflow')
  expect(await alts()).toContain('Subagents: 2 running, 1 earlier')
  await stop('shell')
  expect(await alts()).toContain('Subagents: 1 running, 2 earlier. Task own, Explore, since 12:00. Draw b, designer, stopped 12:04 after 4 min. Draw a, designer, finished 12:04')
})

test('a hundred agents that start or end at once are all counted', async ($, on) => {
  const clock = engine(on)
  await $.session.start(START)
  const raise = $ as unknown as Record<'agent' | 'turn', Record<'spawn' | 'complete', (input: object) => Promise<unknown>>>
  const ids = Array.from({ length: 128 }, (_, nth) => `id${nth}`)

  await Promise.all(ids.map((prompt, nth) => raise.agent.spawn({ tool_use_id: 'w', prompt, description: prompt, subagentType: 'designer', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'opus', background: true, fork: false, workflow: { runId: 'wf_1', agentIndex: nth + 1 } })))
  await clock.advance(2000)
  expect((await said($, 'desktop')).alts).toContain('Subagents: 128 running, 0 earlier')

  await Promise.all(ids.map(agentId => raise.turn.complete({ agentId, turnId: agentId, answer: '', durationMs: 1, isAborted: false, reason: 'answer' })))
  await clock.advance(2000)
  expect((await said($, 'desktop')).alts).toContain('Subagents: none running, 128 earlier')
})

test('each list turns on its own, and an earlier page of calls stays put when a new one comes', async ($, on) => {
  engine(on)
  await $.session.start(START)

  for (let index = 1; index <= 9; index++) {
    await write($, `/a/f${index}.ts`)
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'mobile' })
  const about = async () => (await ui.findAll({ type: 'Svg' })).map(({ props }) => String(props?.alt)).join('\n')
  const range = async () => (await ui.findAll({ type: 'Text' })).map(({ text }) => text).join('\n')
  await ui.press({ key: 'calls-older' })
  expect(await range()).toContain('6–9 of 9')
  expect(await range()).toContain('1–6 of 9')
  expect(await about()).toContain('Earlier: Write, f4.ts, 12:00. Write, f3.ts, 12:00. Write, f2.ts, 12:00. Write, f1.ts, 12:00')

  await bash($, 'ls')
  expect(await range()).toContain('7–10 of 10')
  expect(await about()).toContain('Earlier: Write, f4.ts, 12:00')
  await ui.press({ key: 'calls-newer' })
  await ui.press({ key: 'calls-newer' })
  expect(await range()).toContain('1–5 of 10')
  expect(await about()).toContain('Latest: Bash, ls, 12:00')
  await ui.unmount()
})

test('a call is noted by what it was for, and a connected tool by its name alone', () => {
  expect(callNote('Bash', { command: 'ls -la', description: 'List  files\n' })).toBe('List files')
  expect(callNote('Bash', { command: 'ls -la' })).toBe('ls -la')
  expect(callNote('Edit', { file_path: '/a/b/c.ts', old_string: 'x' })).toBe('c.ts')
  expect(callNote('WebFetch', { url: 'https://example.com/a?key=1', prompt: 'p' })).toBe('example.com')
  expect(callNote('mcp__mail__send_message', { description: 'private', to: 'a@b.c' })).toBe('send message')
  expect(callNote('Poll', {})).toBe('')
  expect([400, 59_000, 240_000, 3_600_000, 5_400_000].map(ms => lasted(ms))).toEqual(['1 s', '59 s', '4 min', '1 h', '1 h 30 min'])
})

test('a subagent that ended before the dashboard loaded is not listed', async ($, on) => {
  engine(on, undefined, () => [agent('one', 'running'), agent('two', 'completed')])
  await $.session.start(START)

  const { alts } = await said($, 'desktop')
  expect(alts).toContain('Subagents: 1 running, 0 earlier. Task one, Explore, since 12:00')
  expect(alts).not.toContain('Task two')
})

test('a change eases from where it was, and then rests', async ($, on) => {
  let reading: object = READING
  const clock = engine(on, () => reading)
  await $.session.start(START)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const source = async () => String((await ui.find({ type: 'Svg' }))?.props?.source)
  expect(await source()).not.toContain('@keyframes')

  reading = { ...READING, context: { tokens: 96_000, window: 200_000, percent: 48 }, cost: { usd: 1.31 } }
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

test('on an earlier page the figures still ease, and only turning it is one step', async ($, on) => {
  let reading: object = READING
  const clock = engine(on, () => reading)
  await $.session.start(START)

  for (let nth = 0; nth < 23; nth++) {
    await write($, `/a/${nth}.ts`)
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const source = async () => String((await ui.find({ type: 'Svg' }))?.props?.source)
  await clock.advance(2000)
  await source()
  await ui.press({ key: 'calls-older' })
  expect(await source()).not.toContain('@keyframes')

  // 43% to 48%, with the list on its second page.
  reading = { ...READING, context: { tokens: 96_000, window: 200_000, percent: 48 }, cost: { usd: 1.31 } }
  await $.command.run({ command: 'oyama', args: '' } as never)
  const moving = await source()
  expect(moving).toContain('4<tspan fill-opacity="0">8</tspan>%')

  // A new call moves where the page starts, which is no turn: it waits, and then its count rolls too.
  await clock.advance(200)
  await write($, '/a/late.ts')
  expect(await source()).toBe(moving)
  await clock.advance(LANDING)
  expect(await source()).toContain('2<tspan fill-opacity="0">4</tspan>')

  // A press doesn't wait for what is still moving.
  await ui.press({ key: 'calls-older' })
  expect(await source()).not.toContain('@keyframes')
  await ui.unmount()
})

test('a picture says how tall it is, and turning a page never changes that', async ($, on) => {
  const clock = engine(on, undefined, () => Array.from({ length: 7 }, (_, nth) => agent(`${nth}`, 'running')))
  await $.session.start(START)

  for (let nth = 0; nth < 23; nth++) {
    await write($, `/a/${nth}.ts`)
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await clock.advance(2000)
  const pictures = async () => (await ui.findAll({ type: 'Svg' })).filter(isCard).map(({ props }) => ({ source: String(props?.source), height: Number(props?.height) }))
  const first = await pictures()
  expect(first.length).toBe(3)

  for (const { source, height } of first) {
    expect(height).toBeGreaterThan(0)
    expect(source).toContain(` height="${height}" viewBox`)
  }

  for (const list of ['calls', 'helpers', 'files']) {
    let turns = 0

    for (; (await ui.find({ key: `${list}-older` })) !== undefined; turns++) {
      await ui.press({ key: `${list}-older` })
      const now = await pictures()
      expect(now.map(({ height }) => height)).toEqual(first.map(({ height }) => height))
      expect(now.map(({ source }) => source).join('')).not.toContain('@keyframes')
    }

    expect(turns).toBeGreaterThan(0)
  }

  await ui.unmount()
})

test('the desktop pane fits its height, and subagents and files share a place when it is short', async ($, on) => {
  const clock = engine(on, undefined, () => Array.from({ length: 9 }, (_, nth) => agent(`${nth}`, 'running')))
  await $.session.start(START)

  for (let nth = 0; nth < 20; nth++) {
    await write($, `/a/${nth}.ts`)
  }

  let shared = 0

  for (const bodyRows of [45, 48, 52, 57, 62, 70, 90]) {
    await clock.advance(2000)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, scroll: { offset: 0, bodyRows } } })
    await clock.advance(2000)

    for (const side of ['helpers', 'files']) {
      const heights = (await ui.findAll({ type: 'Svg' })).filter(isCard).map(({ props }) => Number(props?.height))
      const isShared = (await ui.find({ key: 'side' })) !== undefined
      expect(heights.length).toBe(isShared ? 2 : 3)
      expect(heights.reduce((sum, height) => sum + height, 0) + (heights.length - 1) * 6, `${bodyRows}`).toBeLessThanOrEqual(bodyRows * 20)

      if (isShared) {
        shared++
        expect((await ui.find({ key: `${side}-older` }))?.text).toBe('Older')
        expect((await ui.find({ key: 'side' }))?.text).toBe(side === 'helpers' ? 'Files changed 20' : 'Subagents 9')
        await ui.press({ key: 'side' })
      }
    }

    await ui.unmount()
  }

  expect(shared).toBeGreaterThan(0)
  expect(shared).toBeLessThan(14)
})

for (const args of ['en', 'ja']) test(`however narrow the pane, no control lies over another: ${args}`, async ($, on) => {
  const clock = engine(on, undefined, () => Array.from({ length: 60 }, (_, nth) => agent(`${nth}`, 'running')))
  await $.session.start(START)
  await $.command.run({ command: 'oyama', args } as never)

  for (let nth = 0; nth < 120; nth++) {
    await write($, `/a/${nth}.ts`)
  }

  for (const bodyColumns of [10, 24, 34, 38, 42, 46, 52, 70]) {
    for (const bodyRows of [30, 200]) {
      const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns, scroll: { offset: 0, bodyRows } } })

      for (const list of ['calls', 'files', 'helpers']) {
        if (bodyRows === 30 && list === 'helpers') {
          await ui.press({ key: 'side' })
        }

        await clock.advance(2000)
        // A space is as wide as it says, so one that would have to go back is refused, and nothing is drawn.
        await ui.press({ key: `${list}-older` })
        expect(await ui.find({ key: `${list}-newer` }), `${bodyColumns} ${list}`).toBeDefined()
        await ui.press({ key: `${list}-newer` })

        if (bodyRows === 30 && list === 'calls' && (await ui.find({ key: 'files-older' })) === undefined) {
          await ui.press({ key: 'side' })
        }
      }

      await ui.unmount()
    }
  }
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

test('however much there is, each picture holds it', async ($, on) => {
  let agents = Array.from({ length: 60 }, (_, nth) => agent(`${nth} ${'&'.repeat(80)}`, 'running'))
  const clock = engine(on, undefined, () => agents)
  await $.session.start(START)
  agents = agents.slice(0, 12)
  await $.turn.complete({ reason: 'answer', turnId: 'main', answer: '', durationMs: 1, isAborted: false } as never)

  for (let nth = 0; nth < 90; nth++) {
    await write($, `/a/${'"'.repeat(60)}/${nth}${'&'.repeat(60)}.ts`)
  }

  await clock.advance(2000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const long = async () => Math.max(...(await ui.findAll({ type: 'Svg' })).filter(isCard).map(({ props }) => String(props?.source).length))

  for (const way of ['older', 'newer']) {
    for (const list of ['calls', 'helpers', 'files']) {
      await ui.press({ key: `${list}-${way}` })
    }

    expect(await long(), way).toBeLessThan(131_072)
    await clock.advance(2000)
    expect(await long(), way).toBeLessThan(131_072)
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

test('a file has the icon of its kind', () => {
  const names = ['a.test.ts', 'package.json', 'run.sh', 'Makefile', 'main.CSS', 'index.html', 'README.md', 'LICENSE', 'logo.png', 'rows.csv', 'a.mp4', '.env.local', 'yarn.lock', 'a.zip', '.gitignore', 'no-ending', 'constructor', '']
  expect(names.map(fileKind)).toEqual(['code', 'data', 'shell', 'shell', 'style', 'web', 'text', 'text', 'image', 'table', 'media', 'lock', 'lock', 'archive', 'data', 'file', 'file', 'file'])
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

test('a cost is told as something it would have bought', () => {
  expect(worth(0.004, NOW, 'en')).toBe('absolutely nothing')

  for (let usd = 0.01; usd < 20_000; usd *= 1.07) {
    for (const lang of ['en', 'ja'] as const) {
      const said = new Set(Array.from({ length: 60 }, (_, second) => worth(usd, second * 1000, lang)))
      expect(said.size, `${usd}`).toBeGreaterThan(usd < 0.15 || usd > 1500 ? 0 : 1)
      expect([...said].join(''), `${usd}`).not.toMatch(/undefined|NaN|[{}|]|^$/)
      // Even where there is room for nothing, it says something.
      expect(worth(usd, NOW, lang, () => false)).not.toBe('')
    }
  }

  // Never more than the money would buy, and one of a thing is not in the plural.
  expect(THINGS.map(({ usd, one }) => worth(usd, 0, 'en', text => text === one))).toEqual(THINGS.map(({ one }) => one))
  // The same line while the cost is about the same, whenever it is drawn.
  expect(worth(3.42, NOW, 'en')).toBe(worth(3.421, NOW, 'en'))
})

test('/oyama ja puts every surface in Japanese, and the next session opens in it', async ($, on) => {
  const clock = engine(on, undefined, () => [agent('one', 'running')])
  await $.session.start(START)
  await bash($, 'false')
  await write($, '/a/src/new.ts')
  const ran = await $.command.run({ command: 'oyama', args: ' JA ' } as never)
  expect(ran.text).toBe('ダッシュボードを開きました')

  for (const again of [false, true]) {
    if (again) {
      await $.session.start(START)
    }

    await clock.advance(2000)
    const { alts, sources } = await said($, 'desktop')
    expect(alts).toContain('コンテキスト: 43%使用、86k / 200kトークン。メッセージ 41k、システムツール 18k')
    expect(alts).toContain('今日 11:00に開始。費用は概算でUS$1.24。換算すると')
    expect(alts).toContain('週間の上限: 94%使用。残りわずか。12/26(土) 09:00にリセット')
    expect(alts).toContain('最新: Write、new.ts、12:00。Bash、false、失敗 12:00')
    expect(alts).toContain('new.ts、新規、a/src: 2行追加、0行削除')
    expect(sources.every(source => source.includes('lang="ja"'))).toBe(true)
    expect(sources.join('')).not.toMatch(/>(Context|Started|Cost|Limits|Activity|Latest|Subagents|Files changed)/)

    for (const surface of WRITTEN) {
      const { texts } = await said($, surface)
      expect(texts).toContain('変更ファイル')
      expect(texts).not.toMatch(/Context|Started|Cost|Limits|Activity|Latest|Subagents|Files|running/)
    }
  }

  // Any other word leaves the language alone.
  await $.command.run({ command: 'oyama', args: 'please' } as never)
  expect((await said($, 'desktop')).alts).toContain('コンテキスト')
  await $.command.run({ command: 'oyama', args: 'en' } as never)
  expect((await said($, 'desktop')).alts).toContain('Context: 43% used')
})

test('the languages say the same things', () => {
  expect(Object.keys(TEXT.ja)).toEqual(Object.keys(TEXT.en))
  expect(['ja', '日本語', 'EN', '', 'fr', undefined].map(langOf)).toEqual(['ja', 'ja', 'en', undefined, undefined, undefined])
  expect(bare(helperState({ id: 'a', nth: 0, description: '', type: '', startedAt: NOW, endedAt: NOW + 5_400_000, ending: 'stopped' }, 'ja'))).toBe('13:30に停止、所要1時間30分')
})

test('a limit is read on a ruler, whose reading never leaves it', () => {
  for (const width of [280, 370, 447, 560]) {
    for (const percent of [-5, 0, 3, 50, 89, 90, 97, 100, 140]) {
      for (const lang of ['en', 'ja'] as const) {
        const { marks } = limitsCard({ startedAt: NOW, window: 1, parts: [], limits: [{ kind: 'five_hour', percent }] }, NOW, width, lang)
        const limit = marks.find(mark => mark.key === 'limit-five_hour')
        const own = limit?.kind === 'group' ? limit.marks : []
        const reading = own.find(mark => mark.key === 'reading')
        const used = own.find(mark => mark.key === 'used')
        const x = reading?.kind === 'shape' ? Number(reading.at.x) : NaN
        const left = used?.kind === 'words' ? used.x : NaN
        expect(x).toBeGreaterThan(-2)
        expect(x).toBeLessThan(width - 32)
        expect(left).toBeGreaterThan(-1)
        expect(left).toBeLessThan(width - 32 - 30)
        expect(own.some(mark => mark.key === 'low')).toBe(percent >= 90)
      }
    }
  }
})

test('a call that failed has a slash through its dot', async ($, on) => {
  engine(on)
  await $.session.start(START)
  await bash($, 'ls')
  const slash = /<circle r="[\d.]+"\/><path d="M-/g
  expect((await said($, 'desktop')).sources.join('')).not.toMatch(slash)
  await bash($, 'false')
  // Once among the dots, and once in the list under them.
  expect((await said($, 'mobile')).sources.join('').match(slash)?.length).toBe(2)
})

test('every character has its reading over it, on the cards and nowhere else', async ($, on) => {
  const all: string[] = THINGS.flatMap((_, seed) => [1, 3, 50, 900].map(usd => worth(usd, seed * 1000, 'ja')))
  const strings = (value: unknown): string[] =>
    typeof value === 'string' ? [value] : typeof value === 'function' ? [] : Object.values(value as object).flatMap(strings)
  // What is only read out or said in the chat has none.
  const { noCallsAlt, noHelpersAlt, noFilesAlt, command, opened, nowhere, ...drawn } = TEXT.ja
  all.push(...strings(drawn), TEXT.ja.calls(3), TEXT.ja.running(2), TEXT.ja.hours(1, 30), TEXT.ja.seconds(4), TEXT.ja.peak(9), TEXT.ja.day(new Date(NOW)), TEXT.ja.endedAt(TEXT.ja.ended.failed, '12:00', TEXT.ja.minutes(4)))

  for (const text of all) {
    const { text: plain, over } = readings(text)
    const left = [...plain].filter((letter, index) => /[\u4e00-\u9fff]/.test(letter) && !over.some(({ from, to }) => index >= from && index < to))
    expect(left.join(''), plain).toBe('')
    expect(plain).not.toMatch(/[《》\ue000\ue001]/)
    // A reading never runs into the next one.
    over.forEach(({ from, to, kana }, index) => {
      const middle = measure([...plain].slice(0, from).join(''), 13) + ((to - from) * 13) / 2
      const next = over[index + 1]

      if (next !== undefined) {
        const after = measure([...plain].slice(0, next.from).join(''), 13) + ((next.to - next.from) * 13) / 2
        expect(after - middle, plain).toBeGreaterThan(((kana.length + next.kana.length) * 7) / 2)
      }
    })
    expect(over.every(({ kana }) => /^[ぁ-ん]+$/.test(kana)), plain).toBe(true)
  }

  expect(strings(SAID.ja).join('')).not.toMatch(/[《》\ue000\ue001]/)
  expect(readings(TEXT.ja.running(2)).over).toEqual([{ from: 1, to: 2, kana: 'けん' }, { from: 3, to: 6, kana: 'じっこうちゅう' }])
  expect([1, 2, 3, 4, 6, 8, 10, 13].map(count => readings(counted(count, '本《ほん》')).over[0]?.kana)).toEqual(['ぽん', 'ほん', 'ぼん', 'ほん', 'ぽん', 'ぽん', 'ぽん', 'ぼん'])
  expect([1, 2, 3, 4, 5, 10].map(count => readings(counted(count, '分《ふん》')).over[0]?.kana)).toEqual(['ぷん', 'ふん', 'ぷん', 'ぷん', 'ふん', 'ぷん'])

  engine(on)
  await $.session.start(START)
  await $.command.run({ command: 'oyama', args: 'ja' } as never)
  // A name with the same brackets keeps them, and gets no reading.
  await write($, '/a/報告《最終》.md')

  for (const surface of ['desktop', 'mobile', ...WRITTEN] as const) {
    const { alts, sources, texts } = await said($, surface)
    expect(alts + texts + sources.join('')).not.toMatch(/[\ue000\ue001]/)
    expect(alts + texts).toContain('報告《最終》.md')

    if (sources.length > 0) {
      expect(sources.join('')).toMatch(/最新<tspan[^>]*>さいしん</)
      expect(sources.join('')).toContain('報告《最終》.md')
      expect(alts).not.toContain('さいしん')
    }
  }
})
