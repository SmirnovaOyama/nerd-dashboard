/* Every word the dashboard says, in each of its languages. Names that come from elsewhere,
   such as a tool's, a file's or a task's, stay as they are. */
import { bare, counted, ruby } from './kana'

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

const WEEKDAYS = [ruby`日《にち》`, ruby`月《げつ》`, ruby`火《か》`, ruby`水《すい》`, ruby`木《もく》`, ruby`金《きん》`, ruby`土《ど》`]

// Each word has its reading beside it, which the cards draw over it.
const ja: Text = {
  stop: '。',
  comma: '、',
  of: (some, all) => `${some} / ${all}`,
  range: (first, last, total) => `${first}–${last} / ${total}`,
  newer: ruby`新《あたら》しい項目《こうもく》`,
  older: ruby`古《ふる》い項目《こうもく》`,

  day: at => `${at.getMonth() + 1}/${at.getDate()}(${WEEKDAYS[at.getDay()]})`,
  dayAndTime: (day, time) => `${day} ${time}`,
  seconds: count => counted(count, '秒《びょう》'),
  minutes: count => counted(count, '分《ふん》'),
  hours: (count, minutes) => counted(count, '時間《じかん》') + (minutes === 0 ? '' : counted(minutes, '分《ふん》')),

  context: 'コンテキスト',
  used: ruby`使用量《しようりょう》`,
  parts: {
    Messages: 'メッセージ',
    'System prompt': 'システムプロンプト',
    'System tools': 'システムツール',
    'MCP tools': 'MCPツール',
    Memory: 'メモリ',
    'Memory files': 'メモリファイル',
    Skills: 'スキル',
    'Custom agents': 'カスタムエージェント',
  },
  rest: ruby`その他《た》`,
  turns: ruby`ターンごとの推移《すいい》`,
  peak: percent => ruby`最大《さいだい》${percent}%`,
  nearlyFull: [ruby`もうすぐいっぱいです。/compactで空《あ》けるか、`, ruby`新《あたら》しいセッションを始《はじ》めてください。`],
  contextAlt: (percent, amount) => `コンテキスト: ${percent}%使用${amount === '' ? '' : `、${amount}トークン`}。`,

  session: 'セッション',
  started: ruby`開始《かいし》`,
  today: ruby`今日《きょう》`,
  cost: ruby`費用《ひよう》`,
  estimate: ruby`概算《がいさん》`,
  enoughFor: ruby`換算《かんさん》すると`,
  costAlt: cost => `費用は概算で${cost}。`,
  startedAlt: (day, time) => `${day ?? '今日'} ${time}に開始。`,

  limits: ruby`利用上限《りようじょうげん》`,
  limitNames: { five_hour: ruby`5時間《じかん》の上限《じょうげん》`, seven_day: ruby`週間《しゅうかん》の上限《じょうげん》`, spend_limit: ruby`支出《ししゅつ》の上限《じょうげん》` },
  nearlyUsed: ruby`残《のこ》りわずか`,
  resets: when => `${when}にリセット`,
  hasReset: ruby`計測後《けいそくご》にリセット済《ず》み`,
  limitAlt: (name, percent) => `${name}: ${percent}使用。`,

  activity: 'アクティビティ',
  calls: count => counted(count, '回《かい》'),
  noCalls: ruby`まだツールを使《つか》っていません`,
  noCallsAlt: 'アクティビティ: まだツールを使っていません',
  latest: ruby`最新《さいしん》`,
  earlier: ruby`以前《いぜん》`,
  failed: ruby`失敗《しっぱい》`,
  connector: 'コネクタ',

  helpers: 'サブエージェント',
  noneRunning: ruby`実行中《じっこうちゅう》なし`,
  running: count => counted(count, '件《けん》が実行中《じっこうちゅう》'),
  none: 'まだありません',
  noHelpersAlt: 'サブエージェント: まだありません',
  helpersAlt: (running, past) => `サブエージェント: 実行中${running}件、以前${past}件。`,
  since: time => `${time}から`,
  ended: { finished: ruby`完了《かんりょう》`, stopped: ruby`停止《ていし》`, failed: ruby`失敗《しっぱい》` },
  endedAt: (ending, time, long) => ruby`${time}に${ending}、所要《しょよう》${long}`,

  files: ruby`変更《へんこう》ファイル`,
  noFiles: ruby`まだ変更《へんこう》はありません`,
  noFilesAlt: '変更ファイル: まだありません',
  isNew: ruby`新規《しんき》`,
  isGone: ruby`削除《さくじょ》`,
  inFolder: (state, folder) => `${state}、${folder}`,
  linesAlt: (added, removed) => `${added}行追加、${removed}行削除`,

  command: 'セッションのダッシュボードをチャットの横に表示します。enかjaを付けると言語を選べます',
  opened: 'ダッシュボードを開きました',
  nowhere: 'ここにはダッシュボードを表示できません。',
}

export const TEXT: Record<Lang, Text> = { en, ja }

// The same without the readings, for the terminal, the editor, and what is read out or pressed.
const said = <T>(value: T): T =>
  (typeof value === 'string'
    ? bare(value)
    : typeof value === 'function'
      ? (...given: unknown[]) => said((value as unknown as (...all: unknown[]) => unknown)(...given))
      : Array.isArray(value)
        ? value.map(said)
        : Object.fromEntries(Object.entries(value as object).map(([name, inner]) => [name, said(inner)]))) as T

export const SAID: Record<Lang, Text> = { en, ja: said(ja) }

// What someone may write after /oyama. Anything else is no language.
export function langOf(said: unknown): Lang | undefined {
  const name = String(said ?? '').trim().toLowerCase()

  return ['ja', 'jp', 'japanese', '日本語', '日本语'].includes(name) ? 'ja' : ['en', 'english', '英語', '英语'].includes(name) ? 'en' : undefined
}
