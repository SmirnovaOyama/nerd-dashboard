import { atom, read, update } from 'claude-code'
import type { AgentStatus, EngineInterface, Register, TurnCompleteReason } from 'claude-code'

import { activityCard, contextCard, filesCard, helpersCard, limitsCard, PAINT, PITCH, SPOT, type Spot, stack, tilesCard } from './cards'
import { worth } from './costs'
import { HUES, hueOf, zone } from './palette'
import { draw, type Drawing, EASE_MS, type Scene } from './scene'
import { bare } from './kana'
import { langOf, SAID, TEXT } from './text'
import { callNote, clock, helperState, limitName, limitReset, moment, splitPath, tokens, toolName } from './words'
import type { Activity, ChangedFile, Helper, Pages } from '../types'

/* A session dashboard in the Oyama Journal design system's colours and icons: flat,
   matt paper cards, with no gradient, glow, gloss or glass. The pixel cat and
   terracotta are left out on purpose, so nothing here uses the theme's `claude`
   colour or a primary button, which are both that hue. */

const PANE = { id: 'oyama-dashboard', title: 'Session' }
/* How many rows a page of each list holds: `MOST`, or fewer, down to `LEAST`, where the pane is
   too short for the whole dashboard. Turning a page never makes it taller. */
const MOST: Pages = { calls: 5, helpers: 4, files: 6 }
const LEAST: Pages = { calls: 2, helpers: 2, files: 2 }
const LISTS = ['calls', 'files', 'helpers'] as const
// In points, as the desktop app lays them out: a row of the pane, and the space between two things in it.
const ROW = 20
const SPACE = 6
const KEPT = 500 // subagents that have ended; one workflow can start more than a hundred
const LANDED_MS = EASE_MS + 60
const NEARLY_FULL = 90

const usage = atom({ plugin: 'oyama-dashboard', key: 'usage' } as const, null, { shape: 'usage-2' })
const helpers = atom({ plugin: 'oyama-dashboard', key: 'helpers' } as const, [], { shape: 'helpers-2' })
const files = atom({ plugin: 'oyama-dashboard', key: 'files' } as const, [], { shape: 'files-1' })
const history = atom({ plugin: 'oyama-dashboard', key: 'history' } as const, [], { shape: 'history-2' })
const NO_CALLS: Activity = { counts: {}, recent: [] }
const activity = atom({ plugin: 'oyama-dashboard', key: 'activity' } as const, NO_CALLS, { shape: 'activity-2' })
const FIRST: Pages = { calls: 0, helpers: 0, files: 0 }
const pages = atom({ plugin: 'oyama-dashboard', key: 'pages' } as const, FIRST, { shape: 'pages-1' })
// Which of the two is shown where there's room for one. Until someone picks, the one with news.
const side = atom({ plugin: 'oyama-dashboard', key: 'side' } as const, null, { shape: 'side-1' })
// Kept in the store too, so that every session after this one opens in the same language.
const lang = atom({ plugin: 'oyama-dashboard', key: 'lang' } as const, 'en', { shape: 'lang-1' })

/* What each picture on each surface shows. A change that comes while a picture is still moving waits
   for it to land, so nothing is ever cut off halfway; the timer then draws the newest. */
const showing = new Map<string, { scene: Scene; drawing: Drawing; landsAt: number; pressed: number }>()
// How often someone has turned each list's page.
const pressed: Pages = { calls: 0, helpers: 0, files: 0 }

/* The desktop app puts a new image in place of the old one whenever a picture changes, and
   an image has no height until it has loaded. So the height goes with it: without one the
   pane collapses for a moment and loses the reader's place. A page turns in one step, with no
   easing to wait for. Only the press that turned it does that: on an earlier page, what
   changes later eases as it does on the first. */
async function present($: EngineInterface, picture: string, scene: Scene, list: keyof Pages) {
  const now = await $.clock.now()
  const last = showing.get(picture)
  // While the pane itself is being resized, the picture keeps up with it instead of easing.
  const before = last?.scene.width === scene.width ? last : undefined
  const isStill = before !== undefined && (before.pressed !== pressed[list] || before.scene.lang !== scene.lang)

  if (before !== undefined && now < before.landsAt && !isStill) {
    return framed(before.drawing, before.scene)
  }

  const drawing = draw(scene, PAINT, isStill ? undefined : before?.scene)
  showing.set(picture, { scene, drawing, landsAt: drawing.isMoving ? now + LANDED_MS : now, pressed: pressed[list] })

  if (drawing.isMoving) {
    $.clock.after(LANDED_MS, () => $.ui.invalidate('ui.render'))
  }

  return framed(drawing, scene)
}

// Where a page starts. One past the end of a list that got shorter goes back to its last page.
const startOf = (from: number, size: number, count: number) => (from < count ? from : Math.max(0, Math.ceil(count / size) - 1) * size)

/* As many rows as fill `left`, the height still free with the least in every list. Each group
   takes a row in turn, and lists that share a place are one group. */
function fit(left: number, groups: readonly (readonly (keyof Pages)[])[], counts: Pages): Pages {
  const sizes = { ...LEAST }

  for (let hasGrown = true; hasGrown; ) {
    hasGrown = false

    for (const group of groups) {
      const growing = group.filter(list => sizes[list] < Math.min(MOST[list], counts[list]))
      const needed = Math.max(0, ...growing.map(list => PITCH[list]))

      if (growing.length > 0 && left >= needed) {
        growing.forEach(list => (sizes[list] += 1))
        left -= needed
        hasGrown = true
      }
    }
  }

  return sizes
}

const framed = ({ source, height }: Drawing, { width, alt }: Scene) => ({ source, alt, width, height })

async function measure($: EngineInterface) {
  const { startedAt, context, rateLimits, cost } = await $.session.usage({ breakdown: 'summary' })
  // What the context fills is where Claude Code compacts it, which can be well short of the
  // model's own window: 400k of 1M. The app's own context meter counts against the same.
  const window = context.breakdown?.rawMaxTokens || context.window

  await update($, usage, () => ({
    startedAt,
    window,
    ...(context.tokens !== undefined && { tokens: context.tokens, percent: Math.round((context.tokens / window) * 100) }),
    parts: (context.breakdown?.categories ?? [])
      .filter(({ kind }) => kind === 'used')
      .map(({ name, tokens: count }) => ({ name, tokens: count })),
    limits: rateLimits.map(({ kind, percentUsed, resetsAt }) => ({
      kind,
      percent: percentUsed,
      ...(resetsAt !== undefined && { resetsAt }),
    })),
    ...(cost !== undefined && { usd: cost.usd }),
  }))
}

const ENDINGS: Partial<Record<AgentStatus, Helper['ending']>> = { completed: 'finished', idle: 'finished', failed: 'failed', killed: 'stopped' }
const REASONS: Record<TurnCompleteReason, Helper['ending']> = { answer: 'finished', aborted: 'stopped', refusal: 'failed', error: 'failed' }

/* A workflow can start or end a hundred agents in the same moment. Writing the list all at once, they
   would overtake one another until the engine gives up and drops some. So they write it in turn. */
let written: Promise<unknown> = Promise.resolve()

function changeHelpers($: EngineInterface, change: (list: Helper[]) => Helper[]) {
  const mine = written.then(() => update($, helpers, change))
  written = mine.catch(() => undefined)

  return mine
}

/* `turn` is a subagent's turn that has just begun, or ended for a reason. The engine may
   still list an agent as running once its turn is over, so only a new turn wakes one that
   has ended. One that is no longer listed has ended, but for a workflow's, which never was. */
async function followHelpers($: EngineInterface, turn?: { id: string; reason?: TurnCompleteReason }) {
  const now = await $.clock.now()
  const agents = await $.agent.list()

  await changeHelpers($, list => {
    const known = new Set(list.map(helper => helper.id))
    let nth = Math.max(-1, ...list.map(helper => helper.nth))
    const met = agents
      .filter(({ id, status }) => !known.has(id) && (status === 'running' || id === turn?.id))
      .map(({ id, description, type, startTime }): Helper => ({ id, nth: ++nth, description, type, startedAt: startTime }))

    const all = [...list, ...met].map((helper): Helper => {
      if (helper.id === turn?.id) {
        if (turn.reason !== undefined) {
          return { ...helper, endedAt: now, ending: REASONS[turn.reason] }
        }

        return helper.endedAt === undefined ? helper : { ...helper, startedAt: now, endedAt: undefined, ending: undefined }
      }

      const status = agents.find(agent => agent.id === helper.id)?.status
      const ending = status !== undefined ? ENDINGS[status] : helper.isInWorkflow ? undefined : 'finished'

      return helper.endedAt !== undefined || ending === undefined ? helper : { ...helper, endedAt: now, ending }
    })
    const past = all.filter(isPast).sort((a, b) => b.endedAt - a.endedAt)

    return [...all.filter(helper => !isPast(helper)), ...past.slice(0, KEPT)]
  })
}

// An agent that a workflow's script has just started.
async function meetWorkflowAgent($: EngineInterface, { id, description, type }: Pick<Helper, 'id' | 'description' | 'type'>) {
  const startedAt = await $.clock.now()

  await changeHelpers($, list => {
    const met: Helper = { id, nth: Math.max(-1, ...list.map(({ nth }) => nth)) + 1, description, type, startedAt, isInWorkflow: true }

    return list.some(helper => helper.id === id) ? list : [...list, met]
  })
}

// Once no workflow runs, an agent of one that never said it ended was cut off with it.
async function endWorkflowAgents($: EngineInterface) {
  const now = await $.clock.now()

  await changeHelpers($, list =>
    list.some(helper => helper.isInWorkflow && !isPast(helper))
      ? list.map(helper => (helper.isInWorkflow && !isPast(helper) ? { ...helper, endedAt: now, ending: 'stopped' as const } : helper))
      : list,
  )
}

const isPast = (helper: Helper): helper is Helper & { endedAt: number } => helper.endedAt !== undefined

const lines = (text: string) => (text === '' ? 0 : text.replace(/\n$/, '').split('\n').length)

function countPatch(patch: readonly { lines: string[] }[]) {
  const all = patch.flatMap(hunk => hunk.lines)

  return {
    added: all.filter(line => line.startsWith('+')).length,
    removed: all.filter(line => line.startsWith('-')).length,
  }
}

async function addChange($: EngineInterface, change: ChangedFile) {
  await update($, files, list => {
    const before = list.find(file => file.path === change.path)
    const others = list.filter(file => file !== before)

    // One that was made and thrown away again is no change.
    if (change.isGone && before?.isNew) {
      return others
    }

    // The newest change first, and a file once however often it is edited.
    return [
      {
        path: change.path,
        added: change.added + (before?.added ?? 0),
        removed: change.removed + (before?.removed ?? 0),
        isNew: before?.isNew ?? change.isNew,
        ...(change.isGone && { isGone: true }),
      },
      ...others,
    ].slice(0, 200)
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)

    const kept = langOf(await $.store.get('lang').catch(() => undefined))

    if (kept !== undefined) {
      await update($, lang, () => kept)
    }

    await $.command.register({ name: 'oyama', description: SAID[await read($, lang)].command, argumentHint: '[en | ja]' })
    await measure($)
    await followHelpers($)
    void $.ui.open(PANE)

    return started
  })

  on('command.run', { command: 'oyama' }, async ($, e) => {
    const picked = langOf(e.args)

    if (picked !== undefined) {
      await update($, lang, () => picked)
      await $.store.set('lang', picked)
    }

    await measure($)
    const t = SAID[await read($, lang)]
    const { isPlaced } = await $.ui.open(PANE)

    return { text: isPlaced ? t.opened : t.nowhere }
  })

  on('session.measure', async ($, e, next) => {
    await measure($)
    const { tokens: count } = e.context

    if (count !== undefined && e.changed.includes('context')) {
      await update($, history, list => [...list, count].slice(-2000))
    }

    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)

    if (e.workflow !== undefined && started.agentId !== undefined) {
      await meetWorkflowAgent($, { id: started.agentId, description: e.description, type: e.subagentType })
    }

    return started
  })

  on('classic.Stop', async ($, e, next) => {
    const stopped = await next(e)

    if (e.background_tasks !== undefined && !e.background_tasks.some(({ type }) => type === 'workflow')) {
      await endWorkflowAgents($)
    }

    return stopped
  })

  on('turn.start', async ($, e, next) => {
    const started = await next(e)

    if (e.agentId !== undefined) {
      await followHelpers($, { id: e.agentId })
    }

    return started
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)

    await followHelpers($, e.agentId === undefined ? undefined : { id: e.agentId, reason: e.reason })

    return done
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)

    if (ran.deny === undefined) {
      const call = {
        tool: toolName(e.tool),
        isError: ran.isError === true,
        at: await $.clock.now(),
        note: callNote(e.tool, e as unknown as Record<string, unknown>),
      }

      await update($, activity, ({ counts, recent }) => ({
        counts: { ...counts, [call.tool]: (counts[call.tool] ?? 0) + 1 },
        recent: [...recent, call].slice(-200),
      }))

      // An earlier page keeps the calls it shows while new ones come in ahead of them.
      if ((await read($, pages)).calls > 0) {
        await update($, pages, was => (was.calls > 0 ? { ...was, calls: was.calls + 1 } : was))
      }
    }

    return ran
  })

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const ran = await next(e)

    if (ran.deny === undefined && !ran.isError && !ran.result.staged) {
      await addChange($, { path: ran.result.filePath, ...countPatch(ran.result.structuredPatch), isNew: false })
    }

    return ran
  })

  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const ran = await next(e)

    if (ran.deny === undefined && !ran.isError && !ran.result.staged) {
      const { type, filePath, content, structuredPatch } = ran.result
      const isNew = type === 'create'
      const count = isNew ? { added: lines(content), removed: 0 } : countPatch(structuredPatch)

      await addChange($, { path: filePath, ...count, isNew })
    }

    return ran
  })

  /* A shell command's result says what it changed on disk. `files` holds only the diffs
     small enough to show, and `changedFiles` every path, with its lines counted beside it.
     What a background command changed comes with the result of a later one. A command that
     failed comes with its error alone, so what it changed can't be counted. */
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    const diff = ran.deny === undefined && !ran.isError ? ran.result.bashEditDiff : undefined

    if (diff !== undefined) {
      const shown = new Map(diff.files.map(file => [file.filePath, file]))
      const paths = [...new Set([...(diff.changedFiles ?? []), ...shown.keys()])]

      for (const path of paths) {
        const file = shown.get(path)
        const counted = diff.changedLines?.[diff.changedFiles?.indexOf(path) ?? -1]

        await addChange($, {
          path,
          ...(counted ?? countPatch(file?.hunks ?? [])),
          isNew: file?.created === true || diff.createdFiles?.includes(path) === true,
          isGone: file?.deleted === true || diff.deletedFiles?.includes(path) === true,
        })
      }
    }

    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE.id }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const now = await $.clock.now()
    const seen = await read($, usage)
    const turns = await read($, history)
    const met = await read($, helpers)
    const changed = await read($, files)
    const calls = await read($, activity)
    const turned = await read($, pages)
    const picked = await read($, side)
    const tongue = await read($, lang)
    const t = SAID[tongue]
    const running = met.filter(helper => !isPast(helper))
    const past = met.filter(isPast)
    const counts = { running: running.length, past: past.length }
    const all: Pages = { calls: calls.recent.length, helpers: met.length, files: changed.length }

    const lists = (sizes: Pages) => {
      const from: Pages = {
        calls: startOf(turned.calls, sizes.calls, all.calls),
        helpers: startOf(turned.helpers, sizes.helpers, all.helpers),
        files: startOf(turned.files, sizes.files, all.files),
      }

      return {
        sizes,
        from,
        latest: [...calls.recent].reverse().slice(from.calls, from.calls + sizes.calls),
        agents: [...running, ...past].slice(from.helpers, from.helpers + sizes.helpers),
        shown: changed.slice(from.files, from.files + sizes.files),
      }
    }

    const turn = (list: keyof Pages, to: number) => () => {
      pressed[list] += 1

      return update($, pages, was => ({ ...was, [list]: Math.max(0, to) }))
    }

    // A row of buttons under a list, where the list can't hold them. It stays when a list is at
    // either end, so that what's under it never moves.
    const pager = (list: keyof Pages, { sizes, from }: ReturnType<typeof lists>) => {
      const [start, size, count] = [from[list], sizes[list], all[list]]

      return (
        count > size && (
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap={1}>
            {start > 0 ? (
              <Button key={`${list}-newer`} plain onPress={turn(list, start - size)}>
                {t.newer}
              </Button>
            ) : (
              <Text dimColor>{t.newer}</Text>
            )}
            <Text dimColor>
              {t.range(start + 1, Math.min(count, start + size), count)}
            </Text>
            {start + size < count ? (
              <Button key={`${list}-older`} plain onPress={turn(list, start + size)}>
                {t.older}
              </Button>
            ) : (
              <Text dimColor>{t.older}</Text>
            )}
          </Box>
        )
      )
    }

    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Svg } = $.ui.resolve(e)
      // A column is the width of a "0". The surface scales a card down if this comes out too wide.
      const width = Math.round(Math.min(560, Math.max(280, e.props.bodyColumns * 8.6)))
      const figures = [
        ...(seen === null || seen.percent === undefined ? [] : [contextCard(seen, turns.map(count => (count / seen.window) * 100), width, tongue)]),
        ...(seen === null ? [] : [tilesCard(seen, now, width, tongue)]),
        ...(seen === null || seen.limits.length === 0 ? [] : [limitsCard(seen, now, width, tongue)]),
      ]
      // The desktop app lays buttons over a picture. A phone would write their labels across it.
      const isDrawn = e.surface === 'desktop'
      // A picture for each list, so that its buttons go with it.
      const scenes = ({ sizes, from, agents, shown }: ReturnType<typeof lists>, isAlone = false) => [
        stack([...figures, activityCard(calls, { from: from.calls, size: sizes.calls, isDrawn }, width, tongue)], width, tongue),
        stack([helpersCard(agents, counts, { from: from.helpers, size: sizes.helpers, isDrawn }, width, tongue, isAlone ? `${TEXT[tongue].files} ${all.files}` : undefined)], width, tongue),
        stack([filesCard(shown, changed.length, { from: from.files, size: sizes.files, isDrawn }, width, tongue, isAlone ? `${TEXT[tongue].helpers} ${all.helpers}` : undefined)], width, tongue),
      ] as const
      const [first, second, third] = scenes(lists(LEAST)).map(({ height }) => height) as [number, number, number]
      // A phone scrolls the whole screen, so only the desktop's pane has a height to keep to.
      const room = (isDrawn ? e.props.scroll.bodyRows * ROW : Infinity) - first - SPACE
      const both = room - second - SPACE - third
      const isAlone = both < 0
      const alone = room - Math.max(second, third)
      const page = lists(isAlone ? fit(alone, [['calls'], ['files', 'helpers']], all) : fit(both, [['calls'], ['files'], ['helpers']], all))
      const only = isAlone ? (picked ?? (running.length > 0 ? 'helpers' : 'files')) : undefined
      const [figure, agent, file] = scenes(page, isAlone)
      const top = await present($, `${e.surface}-figures`, figure, 'calls')
      const middle = only !== 'files' && (await present($, `${e.surface}-helpers`, agent, 'helpers'))
      const bottom = only !== 'helpers' && (await present($, `${e.surface}-files`, file, 'files'))

      if (!isDrawn) {
        return (
          <Box flexDirection="column" gap={0.5}>
            <Svg {...top} />
            {pager('calls', page)}
            {middle && <Svg {...middle} />}
            {pager('helpers', page)}
            {bottom && <Svg {...bottom} />}
            {pager('files', page)}
          </Box>
        )
      }

      // Nothing to see, but as wide as it says to the point, which a Box in cells isn't.
      const clear = (long: number, high = SPOT) => (
        <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${long}" height="${high}"/>`} alt="" width={long} height={high} />
      )
      // The spots of a picture are all on one line.
      const pressable = (list: keyof Pages, picture: typeof top, spots: readonly Spot[]) => (
        <Box alignSelf="flex-start">
          <Svg {...picture} />
          {spots.length > 0 && (
            <Box position="absolute" left={0} top={0} flexDirection="column">
              {clear(1, spots[0]?.y ?? 0)}
              <Box flexDirection="row">
                {spots.flatMap(({ key, label, x, width: long }, index) => {
                  const before = spots[index - 1]
                  const gap = x - (before === undefined ? 0 : before.x + before.width)
                  const step = key === 'newer' ? -page.sizes[list] : page.sizes[list]

                  return [
                    clear(gap),
                    <Button
                      key={key === 'side' ? 'side' : `${list}-${key}`}
                      plain
                      label={label}
                      onPress={key === 'side' ? () => update($, side, () => (list === 'files' ? 'helpers' : 'files')) : turn(list, page.from[list] + step)}
                    >
                      {clear(long)}
                    </Button>,
                  ]
                })}
              </Box>
            </Box>
          )}
        </Box>
      )

      return (
        <Box flexDirection="column" gap={0.6}>
          {pressable('calls', top, figure.spots)}
          {middle && pressable('helpers', middle, agent.spots)}
          {bottom && pressable('files', bottom, file.spots)}
        </Box>
      )
    }

    // In characters, for the terminal and the editor.
    const columns = Math.min(48, Math.max(12, e.props.bodyColumns - 2))
    const heading = (title: string, color: string, count = 0) => (
      <Text weight="semibold" color={color}>
        {title}
        {count > 0 && <Text weight="regular"> {count}</Text>}
      </Text>
    )
    const fact = (about: string, said: string) => (
      <Box flexDirection="row" justifyContent="space-between" gap={2}>
        <Text>{about}</Text>
        <Text weight="semibold">{said}</Text>
      </Box>
    )
    const bar = (percent: number) => {
      const long = Math.round((Math.min(100, Math.max(0, percent)) / 100) * columns)

      return (
        <Box mono>
          <Text wrap="clip" color={zone(percent)}>
            {'━'.repeat(long)}
            <Text color="subtle">{'━'.repeat(columns - long)}</Text>
          </Text>
        </Box>
      )
    }

    /* The ruler as characters: a tick to a column in the colour of its zone, and a thick one where
       the reading is. */
    const scale = (percent: number) => {
      const here = Math.round((Math.min(100, Math.max(0, percent)) / 100) * (columns - 1))
      const colors = Array.from({ length: columns }, (_, index) => zone((index / (columns - 1)) * 100))

      return (
        <Box mono>
          <Text wrap="clip">
            {[...new Set(colors)].map(color => {
              const ticks = colors.flatMap((own, index) => (own === color ? [index] : []))

              return (
                <Text>
                  <Text color={color}>{'╷'.repeat(ticks.filter(index => index < here).length)}</Text>
                  {ticks.includes(here) && <Text color={zone(percent)}>┃</Text>}
                  <Text dimColor color={color}>
                    {'╷'.repeat(ticks.filter(index => index > here).length)}
                  </Text>
                </Text>
              )
            })}
          </Text>
        </Box>
      )
    }

    const agentLine = (helper: Helper) => (
      <Text wrap="truncate-end">
        {helper.description}{' '}
        <Text dimColor>
          {helper.type}
          {t.comma}
          {bare(helperState(helper, tongue))}
        </Text>
      </Text>
    )

    const named = (tool: string) => (tool === 'Connector' ? t.connector : tool)
    const page = lists(MOST)
    const awake = page.agents.filter(helper => !isPast(helper))
    const asleep = page.agents.filter(isPast)

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        {seen !== null && seen.percent !== undefined && (
          <Box flexDirection="column">
            {heading(t.context, HUES.sky)}
            {fact(seen.tokens === undefined ? t.used : t.of(tokens(seen.tokens), tokens(seen.window)), `${seen.percent}%`)}
            {bar(seen.percent)}
            {seen.percent >= NEARLY_FULL && (
              <Text color="error">{t.nearlyFull.join(tongue === 'ja' ? '' : ' ')}</Text>
            )}
          </Box>
        )}
        {seen !== null && (
          <Box flexDirection="column">
            {heading(t.session, HUES.pink)}
            {fact(t.started, bare(moment(seen.startedAt, now, tongue)))}
            {seen.usd !== undefined && fact(`${t.cost}${t.comma}${t.estimate.toLowerCase()}`, `US$${seen.usd.toFixed(2)}`)}
            {seen.usd !== undefined && <Text dimColor>{bare([t.enoughFor, worth(seen.usd, seen.startedAt, tongue)].join(tongue === 'ja' ? '' : ' '))}</Text>}
          </Box>
        )}
        {seen !== null && seen.limits.length > 0 && (
          <Box flexDirection="column">
            {heading(t.limits, HUES.mint)}
            {seen.limits.map(limit => (
              <Box flexDirection="column">
                {fact(bare(limitName(limit.kind, tongue)), `${Math.round(limit.percent)}%`)}
                {scale(limit.percent)}
                <Text dimColor>{bare([limit.percent >= NEARLY_FULL && t.nearlyUsed, limitReset(limit, now, tongue)].filter(Boolean).join(t.stop))}</Text>
              </Box>
            ))}
          </Box>
        )}
        <Box flexDirection="column">
          {heading(t.activity, HUES.gold)}
          {Object.keys(calls.counts).length === 0 && <Text dimColor>{t.noCalls}</Text>}
          {Object.entries(calls.counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([tool, count]) => (
              <Text>
                <Text color={HUES[hueOf(tool)]}>●</Text> {named(tool)} <Text dimColor>{count}</Text>
              </Text>
            ))}
          {page.latest.length > 0 && <Text weight="semibold">{page.from.calls > 0 ? t.earlier : t.latest}</Text>}
          {page.latest.map(call => (
            <Text wrap="truncate-end">
              <Text dimColor>{clock(call.at)}</Text> {call.isError && <Text color="error">{t.failed} </Text>}
              {named(call.tool)} <Text dimColor>{call.note}</Text>
            </Text>
          ))}
          {pager('calls', page)}
        </Box>
        <Box flexDirection="column">
          {heading(t.helpers, HUES.pink, running.length)}
          {running.length === 0 && <Text dimColor>{t.noneRunning}</Text>}
          {awake.map(agentLine)}
          {asleep.length > 0 && <Text weight="semibold">{t.earlier}</Text>}
          {asleep.map(agentLine)}
          {pager('helpers', page)}
        </Box>
        <Box flexDirection="column">
          {heading(t.files, HUES.sky, changed.length)}
          {changed.length === 0 && <Text dimColor>{t.noFiles}</Text>}
          {page.shown.map(file => (
            <Text wrap="truncate-end">
              {splitPath(file.path).name} <Text color="success">+{file.added}</Text> <Text color="error">−{file.removed}</Text>
            </Text>
          ))}
          {pager('files', page)}
        </Box>
      </Box>
    )
  })
}
