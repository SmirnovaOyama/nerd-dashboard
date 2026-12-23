import { atom, read, update } from 'claude-code'
import type { AgentStatus, EngineInterface, Register, TurnCompleteReason } from 'claude-code'

import { activityCard, contextCard, filesCard, helpersCard, limitsCard, PAINT, stack, tilesCard } from './cards'
import { HUES, hueOf, zone } from './palette'
import { draw, type Drawing, EASE_MS, type Scene } from './scene'
import { callNote, clock, helperState, limitName, limitReset, moment, splitPath, tokens, toolName } from './words'
import type { Activity, ChangedFile, Helper, Open } from '../types'

/* A session dashboard in the Oyama Journal design system's colours and icons: flat,
   matt paper cards, with no gradient, glow, gloss or glass. The pixel cat and
   terracotta are left out on purpose, so nothing here uses the theme's `claude`
   colour or a primary button, which are both that hue. */

const PANE = { id: 'oyama-dashboard', title: 'Session' }
// How many each list shows, closed and open. A drawing may hold 131,072 characters, and a
// file on the move takes about 1,500.
const SHOWN = { calls: 5, helpers: 3, files: 6 }
const MOST = { calls: 40, helpers: 40, files: 60 }
const KEPT = 100 // subagents that have ended
const LANDED_MS = EASE_MS + 60
const NEARLY_FULL = 90

const usage = atom({ plugin: 'oyama-dashboard', key: 'usage' } as const, null, { shape: 'usage-2' })
const helpers = atom({ plugin: 'oyama-dashboard', key: 'helpers' } as const, [], { shape: 'helpers-2' })
const files = atom({ plugin: 'oyama-dashboard', key: 'files' } as const, [], { shape: 'files-1' })
const history = atom({ plugin: 'oyama-dashboard', key: 'history' } as const, [], { shape: 'history-2' })
const NO_CALLS: Activity = { counts: {}, recent: [] }
const activity = atom({ plugin: 'oyama-dashboard', key: 'activity' } as const, NO_CALLS, { shape: 'activity-2' })
const ALL_CLOSED: Open = { calls: false, helpers: false, files: false }
const open = atom({ plugin: 'oyama-dashboard', key: 'open' } as const, ALL_CLOSED, { shape: 'open-1' })

/* What each picture on each surface shows. A change that comes while a picture is still moving waits
   for it to land, so nothing is ever cut off halfway; the timer then draws the newest. */
const showing = new Map<string, { scene: Scene; drawing: Drawing; landsAt: number; isLong: boolean }>()

/* The desktop app puts a new image in place of the old one whenever a picture changes, and
   an image has no height until it has loaded. So the height goes with it: without one the
   pane collapses for a moment and loses the reader's place. A picture with a list opened in
   it doesn't ease either, since a long one would be repainted all the while it's scrolled. */
async function present($: EngineInterface, picture: string, scene: Scene, isLong: boolean) {
  const now = await $.clock.now()
  const last = showing.get(picture)
  // While the pane itself is being resized, the picture keeps up with it instead of easing.
  const before = last?.scene.width === scene.width ? last : undefined
  const isStill = isLong || before?.isLong === true

  if (before !== undefined && now < before.landsAt && !isStill) {
    return framed(before.drawing, before.scene)
  }

  const drawing = draw(scene, PAINT, isStill ? undefined : before?.scene)
  showing.set(picture, { scene, drawing, landsAt: drawing.isMoving ? now + LANDED_MS : now, isLong })

  if (drawing.isMoving) {
    $.clock.after(LANDED_MS, () => $.ui.invalidate('ui.render'))
  }

  return framed(drawing, scene)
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

/* `turn` is a subagent's turn that has just begun, or ended for a reason. The engine may
   still list an agent as running once its turn is over, so only a new turn wakes one that
   has ended. */
async function followHelpers($: EngineInterface, turn?: { id: string; reason?: TurnCompleteReason }) {
  const now = await $.clock.now()
  const agents = await $.agent.list()

  await update($, helpers, list => {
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
      const ending = status === undefined ? 'finished' : ENDINGS[status]

      return helper.endedAt !== undefined || ending === undefined ? helper : { ...helper, endedAt: now, ending }
    })
    const past = all.filter(isPast).sort((a, b) => b.endedAt - a.endedAt)

    return [...all.filter(helper => !isPast(helper)), ...past.slice(0, KEPT)]
  })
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

    await $.command.register({ name: 'oyama', description: 'Show the session dashboard beside the chat' })
    await measure($)
    await followHelpers($)
    void $.ui.open(PANE)

    return started
  })

  on('command.run', { command: 'oyama' }, async $ => {
    await measure($)
    const { isPlaced } = await $.ui.open(PANE)

    return { text: isPlaced ? 'Dashboard opened' : 'There’s nowhere to show the dashboard here.' }
  })

  on('session.measure', async ($, e, next) => {
    await measure($)
    const { tokens: count } = e.context

    if (count !== undefined && e.changed.includes('context')) {
      await update($, history, list => [...list, count].slice(-2000))
    }

    return next(e)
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
    const isOpen = await read($, open)
    const running = met.filter(helper => !isPast(helper))
    const past = met.filter(isPast)
    const counts = { running: running.length, past: past.length }

    const size = (list: keyof Open) => (isOpen[list] ? MOST : SHOWN)[list]
    const awake = running.slice(0, MOST.helpers)
    const asleep = past.slice(0, Math.min(size('helpers'), MOST.helpers - awake.length))
    const shown = changed.slice(0, size('files'))

    const more = (list: keyof Open, count: number) =>
      count > SHOWN[list] && (
        <Box flexDirection="row">
          <Button key={`${list}-more`} plain onPress={() => update($, open, was => ({ ...was, [list]: !was[list] }))}>
            {isOpen[list] ? 'Show fewer' : `Show ${Math.min(MOST[list], count) - SHOWN[list]} more`}
          </Button>
        </Box>
      )

    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Svg } = $.ui.resolve(e)
      // A column is the width of a "0". The surface scales a card down if this comes out too wide.
      const width = Math.round(Math.min(560, Math.max(280, e.props.bodyColumns * 8.2)))
      const figures = [
        ...(seen === null || seen.percent === undefined ? [] : [contextCard(seen, turns.map(count => (count / seen.window) * 100), width)]),
        ...(seen === null ? [] : [tilesCard(seen, now, width)]),
        ...(seen === null || seen.limits.length === 0 ? [] : [limitsCard(seen, now, width)]),
        activityCard(calls, size('calls'), width),
      ]
      // A picture for each list that opens, so that its button is right under it.
      const top = await present($, `${e.surface}-figures`, stack(figures, width), isOpen.calls)
      const middle = await present($, `${e.surface}-helpers`, stack([helpersCard(awake, asleep, counts, width)], width), isOpen.helpers)
      const bottom = await present($, `${e.surface}-files`, stack([filesCard(shown, changed.length, width)], width), isOpen.files)

      return (
        <Box flexDirection="column" gap={0.5}>
          <Svg {...top} />
          {more('calls', calls.recent.length)}
          <Svg {...middle} />
          {more('helpers', past.length)}
          <Svg {...bottom} />
          {more('files', changed.length)}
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

    const agentLine = (helper: Helper) => (
      <Text wrap="truncate-end">
        {helper.description}{' '}
        <Text dimColor>
          {helper.type}, {helperState(helper)}
        </Text>
      </Text>
    )

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        {seen !== null && seen.percent !== undefined && (
          <Box flexDirection="column">
            {heading('Context', HUES.sky)}
            {fact(seen.tokens === undefined ? 'Used' : `${tokens(seen.tokens)} of ${tokens(seen.window)}`, `${seen.percent}%`)}
            {bar(seen.percent)}
            {seen.percent >= NEARLY_FULL && (
              <Text color="error">Nearly full. Run /compact to make room, or start a new session.</Text>
            )}
          </Box>
        )}
        {seen !== null && (
          <Box flexDirection="column">
            {heading('Session', HUES.pink)}
            {fact('Started', moment(seen.startedAt, now))}
            {seen.usd !== undefined && fact('Cost, an estimate', `US$${seen.usd.toFixed(2)}`)}
          </Box>
        )}
        {seen !== null && seen.limits.length > 0 && (
          <Box flexDirection="column">
            {heading('Limits', HUES.mint)}
            {seen.limits.map(limit => (
              <Box flexDirection="column">
                {fact(limitName(limit.kind), `${Math.round(limit.percent)}%`)}
                {bar(limit.percent)}
                <Text dimColor>{limitReset(limit, now) ?? ''}</Text>
              </Box>
            ))}
          </Box>
        )}
        <Box flexDirection="column">
          {heading('Activity', HUES.gold)}
          {Object.keys(calls.counts).length === 0 && <Text dimColor>No tools used yet</Text>}
          {Object.entries(calls.counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([tool, count]) => (
              <Text>
                <Text color={HUES[hueOf(tool)]}>●</Text> {tool} <Text dimColor>{count}</Text>
              </Text>
            ))}
          {calls.recent.length > 0 && <Text weight="semibold">Latest</Text>}
          {calls.recent
            .slice(-size('calls'))
            .reverse()
            .map(call => (
              <Text wrap="truncate-end">
                <Text dimColor>{clock(call.at)}</Text> {call.isError && <Text color="error">Failed </Text>}
                {call.tool} <Text dimColor>{call.note}</Text>
              </Text>
            ))}
          {more('calls', calls.recent.length)}
        </Box>
        <Box flexDirection="column">
          {heading('Subagents', HUES.pink, running.length)}
          {running.length === 0 && <Text dimColor>None running</Text>}
          {awake.map(agentLine)}
          {asleep.length > 0 && <Text weight="semibold">Earlier</Text>}
          {asleep.map(agentLine)}
          {more('helpers', past.length)}
        </Box>
        <Box flexDirection="column">
          {heading('Files changed', HUES.sky, changed.length)}
          {changed.length === 0 && <Text dimColor>No files changed yet</Text>}
          {shown.map(file => (
            <Text wrap="truncate-end">
              {splitPath(file.path).name} <Text color="success">+{file.added}</Text> <Text color="error">−{file.removed}</Text>
            </Text>
          ))}
          {more('files', changed.length)}
        </Box>
      </Box>
    )
  })
}
