/* Every word the dashboard says, in each of its languages. Names that come from elsewhere,
   such as a tool's, a file's or a task's, stay as they are. */
export type Lang = 'en' | 'ja'

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const en = {
  // the first where a sentence ends, the second between things in a list
  stop: '. ',
  comma: ', ',
  of: (some: string, all: string) => `${some} of ${all}`,
  range: (first: number, last: number, total: number) => `${first}–${last} of ${total}`,
  newer: 'Newer',
  older: 'Older',

  day: (at: Date) => `${DAYS[at.getDay()]} ${at.getDate()} ${MONTHS[at.getMonth()]}`,
  dayAndTime: (day: string, time: string) => `${day}, ${time}`,
  seconds: (count: number) => `${count} s`,
  minutes: (count: number) => `${count} min`,
  hours: (count: number, minutes: number) => `${count} h${minutes === 0 ? '' : ` ${minutes} min`}`,

  context: 'Context',
  used: 'Used',
  parts: {} as Record<string, string>,
  rest: 'Everything else',
  turns: 'Turn by turn',
  peak: (percent: number) => `Peak ${percent}%`,
  nearlyFull: ['Nearly full. Run /compact to make room,', 'or start a new session.'] as readonly [string, string],
  contextAlt: (percent: number, amount: string) => `Context: ${percent}% used${amount === '' ? '' : `, ${amount} tokens`}. `,

  session: 'Session',
  started: 'Started',
  today: 'Today',
  cost: 'Cost',
  estimate: 'Estimate',
  enoughFor: 'Enough for',
  costAlt: (cost: string) => `Estimated cost ${cost}.`,
  startedAlt: (day: string | undefined, time: string) => `Started ${day ?? 'today'}, ${time}.`,

  limits: 'Limits',
  limitNames: { five_hour: '5-hour limit', seven_day: 'Weekly limit', spend_limit: 'Spend limit' } as Record<string, string>,
  nearlyUsed: 'Nearly used up',
  resets: (when: string) => `Resets ${when}`,
  hasReset: 'Has reset since this reading',
  limitAlt: (name: string, percent: string) => `${name}: ${percent} used. `,

  activity: 'Activity',
  calls: (count: number) => plural(count, 'call', 'calls'),
  noCalls: 'No tools used yet',
  noCallsAlt: 'Activity: no tools used yet',
  latest: 'Latest',
  earlier: 'Earlier',
  failed: 'Failed',
  connector: 'Connector',

  helpers: 'Subagents',
  noneRunning: 'None running',
  running: (count: number) => `${count} running`,
  none: 'None yet',
  noHelpersAlt: 'Subagents: none yet',
  helpersAlt: (running: number, past: number) => `Subagents: ${running === 0 ? 'none' : running} running, ${past} earlier. `,
  since: (time: string) => `since ${time}`,
  ended: { finished: 'finished', stopped: 'stopped', failed: 'failed' },
  endedAt: (ending: string, time: string, long: string) => `${ending} ${time} after ${long}`,

  files: 'Files changed',
  noFiles: 'No files changed yet',
  noFilesAlt: 'Files changed: none yet',
  isNew: 'New',
  isGone: 'Deleted',
  inFolder: (state: string, folder: string) => `${state}, in ${folder}`,
  linesAlt: (added: number, removed: number) => `${added} added, ${removed} removed`,

  command: 'Show the session dashboard beside the chat. Add en or ja to choose its language',
  opened: 'Dashboard opened',
  nowhere: 'There’s nowhere to show the dashboard here.',
}

export type Text = typeof en

const ja: Text = {
  stop: '。',
  comma: '、',
  of: (some, all) => `${some} / ${all}`,
  range: (first, last, total) => `${first}–${last} / ${total}`,
  newer: '新しい項目',
  older: '古い項目',

  day: at => `${at.getMonth() + 1}/${at.getDate()}(${'日月火水木金土'[at.getDay()]})`,
  dayAndTime: (day, time) => `${day} ${time}`,
  seconds: count => `${count}秒`,
  minutes: count => `${count}分`,
  hours: (count, minutes) => `${count}時間${minutes === 0 ? '' : `${minutes}分`}`,

  context: 'コンテキスト',
  used: '使用量',
  parts: {
    Messages: 'メッセージ',
    'System prompt': 'システムプロンプト',
    'System tools': 'システムツール',
    'MCP tools': 'MCPツール',
    'Memory files': 'メモリファイル',
    Skills: 'スキル',
    'Custom agents': 'カスタムエージェント',
  },
  rest: 'その他',
  turns: 'ターンごとの推移',
  peak: percent => `最大${percent}%`,
  nearlyFull: ['もうすぐいっぱいです。/compactで空けるか、', '新しいセッションを始めてください。'],
  contextAlt: (percent, amount) => `コンテキスト: ${percent}%使用${amount === '' ? '' : `、${amount}トークン`}。`,

  session: 'セッション',
  started: '開始',
  today: '今日',
  cost: '費用',
  estimate: '概算',
  enoughFor: '換算すると',
  costAlt: cost => `費用は概算で${cost}。`,
  startedAlt: (day, time) => `${day ?? '今日'} ${time}に開始。`,

  limits: '利用上限',
  limitNames: { five_hour: '5時間の上限', seven_day: '週間の上限', spend_limit: '支出の上限' },
  nearlyUsed: '残りわずか',
  resets: when => `${when}にリセット`,
  hasReset: '計測後にリセット済み',
  limitAlt: (name, percent) => `${name}: ${percent}使用。`,

  activity: 'アクティビティ',
  calls: count => `${count}回`,
  noCalls: 'まだツールを使っていません',
  noCallsAlt: 'アクティビティ: まだツールを使っていません',
  latest: '最新',
  earlier: '以前',
  failed: '失敗',
  connector: 'コネクタ',

  helpers: 'サブエージェント',
  noneRunning: '実行中なし',
  running: count => `${count}件実行中`,
  none: 'まだありません',
  noHelpersAlt: 'サブエージェント: まだありません',
  helpersAlt: (running, past) => `サブエージェント: 実行中${running}件、以前${past}件。`,
  since: time => `${time}から`,
  ended: { finished: '完了', stopped: '停止', failed: '失敗' },
  endedAt: (ending, time, long) => `${time}に${ending}、所要${long}`,

  files: '変更ファイル',
  noFiles: 'まだ変更はありません',
  noFilesAlt: '変更ファイル: まだありません',
  isNew: '新規',
  isGone: '削除',
  inFolder: (state, folder) => `${state}、${folder}`,
  linesAlt: (added, removed) => `${added}行追加、${removed}行削除`,

  command: 'セッションのダッシュボードをチャットの横に表示します。enかjaを付けると言語を選べます',
  opened: 'ダッシュボードを開きました',
  nowhere: 'ここにはダッシュボードを表示できません。',
}

export const TEXT: Record<Lang, Text> = { en, ja }

// What someone may write after /oyama. Anything else is no language.
export function langOf(said: unknown): Lang | undefined {
  const name = String(said ?? '').trim().toLowerCase()

  return ['ja', 'jp', 'japanese', '日本語', '日本语'].includes(name) ? 'ja' : ['en', 'english', '英語', '英语'].includes(name) ? 'en' : undefined
}
