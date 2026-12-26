// One rate-limit window, as the engine last read it.
export type Limit = { kind: string; percent: number; resetsAt?: string }

// What fills the context: messages, tools, memory files.
export type Part = { name: string; tokens: number }

// The session's figures. One the engine doesn't have is left out, never zero.
export type Usage = {
  startedAt: number
  window: number // where the context is compacted, or the model's own window
  tokens?: number
  percent?: number
  parts: Part[]
  limits: Limit[]
  usd?: number
}

// A subagent, kept after it ends. `nth` is its place in the order they came, which picks its colour while it runs.
// `isInWorkflow` marks one that a workflow's script started, which the engine never lists.
export type Helper = {
  id: string
  nth: number
  description: string
  type: string
  startedAt: number
  endedAt?: number
  ending?: 'finished' | 'stopped' | 'failed'
  isInWorkflow?: true
}

export type ChangedFile = { path: string; added: number; removed: number; isNew: boolean; isGone?: boolean }

// `note` is what the call was for, in a few words, or '' when it doesn't say.
export type Call = { tool: string; isError: boolean; at: number; note: string }

// Every call counted, and the latest ones in order.
export type Activity = { counts: Record<string, number>; recent: Call[] }

// A number for each list: how many newer rows its page leaves out, or how many it holds.
export type Pages = { calls: number; helpers: number; files: number }

declare module 'claude-code' {
  interface PluginState {
    'oyama-dashboard': {
      usage: Shaped<Usage | null>
      history: Shaped<number[]> // the tokens in context at each reading
      helpers: Shaped<Helper[]>
      files: Shaped<ChangedFile[]>
      activity: Shaped<Activity>
      pages: Shaped<Pages>
      side: Shaped<'helpers' | 'files' | null>
      lang: Shaped<'en' | 'ja'>
    }
  }
}
