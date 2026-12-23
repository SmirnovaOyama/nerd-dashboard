import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { activityCard, contextCard, filesCard, helpersCard, limitsCard, PAINT, stack, tilesCard } from './cards'
import { HUES, hueOf, zone } from './palette'
import { draw, type Drawing, EASE_MS, type Scene } from './scene'
import { clock, limitName, limitReset, moment, splitPath, tokens, toolName } from './words'
import type { Activity, ChangedFile } from '../types'

/* A session dashboard in the Oyama Journal design system's colours and icons: flat,
   matt paper cards, with no gradient, glow, gloss or glass. The pixel cat and
   terracotta are left out on purpose, so nothing here uses the theme's `claude`
   colour or a primary button, which are both that hue. */

const PANE = { id: 'oyama-dashboard', title: 'Session' }
const SHOWN = 6
const MOST = 60 // a drawing may hold 131,072 characters, and a file on the move takes about 1,500
const LANDED_MS = EASE_MS + 60
const NEARLY_FULL = 90

const usage = atom({ plugin: 'oyama-dashboard', key: 'usage' } as const, null, { shape: 'usage-2' })
const helpers = atom({ plugin: 'oyama-dashboard', key: 'helpers' } as const, [], { shape: 'helpers-1' })
const files = atom({ plugin: 'oyama-dashboard', key: 'files' } as const, [], { shape: 'files-1' })
const history = atom({ plugin: 'oyama-dashboard', key: 'history' } as const, [], { shape: 'history-1' })
const NO_CALLS: Activity = { counts: {}, recent: [] }
const activity = atom({ plugin: 'oyama-dashboard', key: 'activity' } as const, NO_CALLS, { shape: 'activity-1' })
const isListOpen = atom({ plugin: 'oyama-dashboard', key: 'isListOpen' } as const, false)

/* What each surface shows. A change that comes while a picture is still moving waits
   for it to land, so nothing is ever cut off halfway; the timer then draws the newest. */
const showing = new Map<string, { scene: Scene; drawing: Drawing; landsAt: number }>()

async function present($: EngineInterface, surface: string, scene: Scene) {
  const now = await $.clock.now()
  const last = showing.get(surface)
  // While the pane itself is being resized, the picture keeps up with it instead of easing.
  const before = last?.scene.width === scene.width ? last : undefined

  if (before !== undefined && now < before.landsAt) {
    return { source: before.drawing.source, alt: before.scene.alt }
  }

  const drawing = draw(scene, PAINT, before?.scene)
  showing.set(surface, { scene, drawing, landsAt: drawing.isMoving ? now + LANDED_MS : now })

  if (drawing.isMoving) {
    $.clock.after(LANDED_MS, () => $.ui.invalidate('ui.render'))
  }

  return { source: drawing.source, alt: scene.alt }
}

async function measure($: EngineInterface) {
  const { startedAt, context, rateLimits, cost } = await $.session.usage({ breakdown: 'summary' })

  await update($, usage, () => ({
    startedAt,
    window: context.window,
    ...(context.tokens !== undefined && { tokens: context.tokens }),
    ...(context.percent !== undefined && { percent: context.percent }),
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

// `ended` is an agent whose turn is over, which the engine may still list as running.
async function countHelpers($: EngineInterface, ended?: string) {
  const running = (await $.agent.list()).filter(agent => agent.status === 'running' && agent.id !== ended)

  await update($, helpers, () =>
    running.map(({ id, description, type, startTime }) => ({ id, description, type, startedAt: startTime })),
  )
}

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

    // The newest change first, and a file once however often it is edited.
    return [
      {
        path: change.path,
        added: change.added + (before?.added ?? 0),
        removed: change.removed + (before?.removed ?? 0),
        isNew: before?.isNew ?? change.isNew,
      },
      ...list.filter(file => file !== before),
    ].slice(0, 200)
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)

    await $.command.register({ name: 'oyama', description: 'Show the session dashboard beside the chat' })
    await measure($)
    await countHelpers($)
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
    const { percent } = e.context

    if (percent !== undefined && e.changed.includes('context')) {
      await update($, history, list => [...list, percent].slice(-2000))
    }

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    const started = await next(e)

    if (e.agentId !== undefined) {
      await countHelpers($)
    }

    return started
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)

    if (e.agentId !== undefined) {
      await countHelpers($, e.agentId)
    }

    return done
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)

    if (ran.deny === undefined) {
      const call = { tool: toolName(e.tool), isError: ran.isError === true }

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

  on('ui.render', { component: 'Pane', requestId: PANE.id }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const now = await $.clock.now()
    const seen = await read($, usage)
    const turns = await read($, history)
    const running = await read($, helpers)
    const changed = await read($, files)
    const calls = await read($, activity)
    const isOpen = await read($, isListOpen)
    const shown = changed.slice(0, isOpen ? MOST : SHOWN)

    const more = changed.length > SHOWN && (
      <Box flexDirection="row">
        <Button key="files-more" plain onPress={() => update($, isListOpen, open => !open)}>
          {isOpen ? 'Show fewer' : `Show ${Math.min(MOST, changed.length) - SHOWN} more`}
        </Button>
      </Box>
    )

    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Svg } = $.ui.resolve(e)
      // A column is the width of a "0". The surface scales a card down if this comes out too wide.
      const width = Math.round(Math.min(560, Math.max(280, e.props.bodyColumns * 8.4)))
      const cards = [
        ...(seen === null || seen.percent === undefined ? [] : [contextCard(seen, turns, width)]),
        ...(seen === null ? [] : [tilesCard(seen, now, width)]),
        ...(seen === null || seen.limits.length === 0 ? [] : [limitsCard(seen, now, width)]),
        activityCard(calls, width),
        helpersCard(running, width),
        filesCard(shown, changed.length, width),
      ]
      const { source, alt } = await present($, e.surface, stack(cards, width))

      return (
        <Box flexDirection="column" gap={0.5}>
          <Svg source={source} alt={alt} />
          {more}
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
        </Box>
        <Box flexDirection="column">
          {heading('Subagents', HUES.pink, running.length)}
          {running.length === 0 && <Text dimColor>None running</Text>}
          {running.map(helper => (
            <Text wrap="truncate-end">
              {helper.description}
              <Text dimColor>
                {' '}
                {helper.type}, since {clock(helper.startedAt)}
              </Text>
            </Text>
          ))}
        </Box>
        <Box flexDirection="column">
          {heading('Files changed', HUES.sky, changed.length)}
          {changed.length === 0 && <Text dimColor>No files changed yet</Text>}
          {shown.map(file => (
            <Text wrap="truncate-end">
              {splitPath(file.path).name} <Text color="success">+{file.added}</Text> <Text color="error">−{file.removed}</Text>
            </Text>
          ))}
          {more}
        </Box>
      </Box>
    )
  })
}
