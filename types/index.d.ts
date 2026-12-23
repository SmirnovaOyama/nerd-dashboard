// One rate-limit window, as the engine last read it.
export type Limit = { kind: string; percent: number; resetsAt?: string }

// What fills the context: messages, tools, memory files.
export type Part = { name: string; tokens: number }

// The session's figures. One the engine doesn't have is left out, never zero.
export type Usage = {
  startedAt: number
  window: number
  tokens?: number
  percent?: number
  parts: Part[]
  limits: Limit[]
  usd?: number
}

export type Helper = { id: string; description: string; type: string; startedAt: number }

export type ChangedFile = { path: string; added: number; removed: number; isNew: boolean }

export type Call = { tool: string; isError: boolean }

// Every call counted, and the latest ones in order.
export type Activity = { counts: Record<string, number>; recent: Call[] }

declare module 'claude-code' {
  interface PluginState {
    'oyama-dashboard': {
      usage: Shaped<Usage | null>
      history: Shaped<number[]>
      helpers: Shaped<Helper[]>
      files: Shaped<ChangedFile[]>
      activity: Shaped<Activity>
      isListOpen: boolean
    }
  }
}
