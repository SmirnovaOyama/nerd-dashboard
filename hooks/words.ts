/* The journal's mechanics: sentence case, 24-hour clocks, day then month, no full
   stop on a label, and a sentence for anything that asks something of the reader. */
import { type Lang, TEXT } from './text'
import type { Helper, Limit } from '../types'

const two = (value: number) => String(value).padStart(2, '0')

export function clock(ms: number): string {
  const at = new Date(ms)

  return `${two(at.getHours())}:${two(at.getMinutes())}`
}

// The day of a time, unless it is today.
export function dayOf(ms: number, now: number, lang: Lang = 'en'): string | undefined {
  const at = new Date(ms)

  return at.toDateString() === new Date(now).toDateString() ? undefined : TEXT[lang].day(at)
}

// The time alone for today, and the day with it for any other.
export function moment(ms: number, now: number, lang: Lang = 'en'): string {
  const day = dayOf(ms, now, lang)

  return day === undefined ? clock(ms) : TEXT[lang].dayAndTime(day, clock(ms))
}

// How long something took, in its two largest units at most.
export function lasted(ms: number, lang: Lang = 'en'): string {
  const t = TEXT[lang]
  const seconds = Math.max(1, Math.round(ms / 1000))

  if (seconds < 60) {
    return t.seconds(seconds)
  }

  const minutes = Math.round(seconds / 60)

  return minutes < 60 ? t.minutes(minutes) : t.hours(Math.floor(minutes / 60), minutes % 60)
}

// Where a subagent stands: "since 12:00", or "finished 12:04 after 4 min".
export function helperState({ startedAt, endedAt, ending = 'finished' }: Helper, lang: Lang = 'en'): string {
  const t = TEXT[lang]

  return endedAt === undefined ? t.since(clock(startedAt)) : t.endedAt(t.ended[ending], clock(endedAt), lasted(endedAt - startedAt, lang))
}

export function tokens(count: number): string {
  if (count < 1000) {
    return String(count)
  }

  // From 999,500 a rounded "1000k" would be 1M.
  return count < 999_500 ? `${Math.round(count / 1000)}k` : `${Number((count / 1_000_000).toFixed(2))}M`
}

export function limitName(kind: string, lang: Lang = 'en'): string {
  const words = kind.replaceAll('_', ' ')

  return TEXT[lang].limitNames[kind] ?? words.charAt(0).toUpperCase() + words.slice(1)
}

export function limitReset(limit: Limit, now: number, lang: Lang = 'en'): string | undefined {
  const at = limit.resetsAt === undefined ? NaN : Date.parse(limit.resetsAt)

  if (Number.isNaN(at)) {
    return undefined
  }

  return at <= now ? TEXT[lang].hasReset : TEXT[lang].resets(moment(at, now, lang))
}

export function splitPath(path: string): { name: string; folder: string } {
  const parts = path.split(/[\\/]/).filter(Boolean)

  return { name: parts.at(-1) ?? path, folder: parts.slice(-3, -1).join('/') }
}

// An MCP tool goes by its server: `mcp__Claude_Browser__navigate` is Claude Browser.
export function toolName(tool: string): string {
  const server = /^mcp__(.+?)__/.exec(tool)?.[1]

  if (server === undefined) {
    return tool
  }

  // A connector the person added is named by an id, which says nothing.
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(server)) {
    return 'Connector'
  }

  const words = server.replace(/^plugin_[^_]+_/, '').replaceAll(/[_-]+/g, ' ').trim()

  return words.charAt(0).toUpperCase() + words.slice(1)
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 120)

/* What a call was for: the words it came with, else what it was pointed at. A connected
   tool's own fields can hold anything, a message or a password, so it goes by its name. */
export function callNote(tool: string, input: Record<string, unknown>): string {
  const method = /^mcp__.+?__(.+)$/.exec(tool)?.[1]

  if (method !== undefined) {
    return oneLine(method.replaceAll(/[_-]+/g, ' '))
  }

  const field = (name: string) => (typeof input[name] === 'string' ? input[name] : '')
  const path = field('file_path') || field('notebook_path')
  const site = /^https?:\/\/([^/?#@]+)(?:[/?#]|$)/.exec(field('url'))?.[1] ?? ''

  return oneLine(field('description') || (path && splitPath(path).name) || field('pattern') || field('query') || field('skill') || site || field('command'))
}
