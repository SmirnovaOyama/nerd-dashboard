/* Furigana: how a Japanese word is read, in small hiragana over its characters. The words are
   written 失敗《しっぱい》, and carry their readings between two private characters from there
   on, so that a file or a task with 《 》 in its own name is never taken for one. */
const [OPEN, CLOSE] = ['\ue000', '\ue001']
const READING = /\ue000[^\ue001]*\ue001/g
const KANJI = /[\u3005\u4e00-\u9fff]/

export type Reading = { from: number; to: number; kana: string }

export const marked = (text: string) => text.replaceAll('《', OPEN).replaceAll('》', CLOSE)

// Only what is written here is marked, never a value put into it.
export const ruby = (parts: TemplateStringsArray, ...values: readonly (string | number)[]) =>
  parts.map((part, index) => marked(part) + (values[index] ?? '')).join('')

// The words alone, for anything that can't draw the readings.
export const bare = (text: string) => text.replace(READING, '')

export const hasReading = (text: string) => text.includes(OPEN)

// The words, and which of their characters each reading goes over.
export function readings(text: string): { text: string; over: readonly Reading[] } {
  const letters: string[] = []
  const over: Reading[] = []

  for (const piece of text.split(/(\ue000[^\ue001]*\ue001)/)) {
    if (!piece.startsWith(OPEN)) {
      letters.push(...piece)
      continue
    }

    let from = letters.length
    // A word right after another one starts where that one ends: 2件実行中.
    const start = over.at(-1)?.to ?? 0

    while (from > start && KANJI.test(letters[from - 1] ?? '')) {
      from--
    }

    if (from < letters.length) {
      over.push({ from, to: letters.length, kana: piece.slice(1, -1) })
    }
  }

  return { text: letters.join(''), over }
}

/* Some counters are read by the number before them: 2本 is にほん, 3本 さんぼん and 6本 ろっぽん.
   What matters is the last digit. */
const SOUNDS: Record<string, readonly [string, string, string]> = {
  // as written, then after 1, 6, 8 and 0, then after 3
  ほん: ['ほん', 'ぽん', 'ぼん'],
  はい: ['はい', 'ぱい', 'ばい'],
  ふん: ['ふん', 'ぷん', 'ぷん'],
}

export function counted(count: number, text: string): string {
  const last = count % 10

  return `${count}${marked(text).replace(/^([\u4e00-\u9fff]+\ue000)(ほん|はい|ふん)/, (_, before: string, kana: string) => {
    const [plain, hard, soft] = SOUNDS[kana] ?? [kana, kana, kana]

    return before + (last === 3 ? soft : [1, 6, 8, 0].includes(last) || (kana === 'ふん' && last === 4) ? hard : plain)
  })}`
}
