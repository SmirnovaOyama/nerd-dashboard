/* What a session's cost would have bought. The prices are rough ones, in US dollars, and only
   here to pick a thing of about the right size. `{n}` is how many, rounded down, so that
   "enough for" is always true. */
import type { Lang } from './text'

type Thing = { usd: number; one: string; many: string; ja: string; most?: number }

const thing = (usd: number, one: string, many: string, ja: string, most?: number): Thing => ({ usd, one, many, ja, ...(most !== undefined && { most }) })

export const THINGS: readonly Thing[] = [
  thing(0.01, 'one penny, if you can still find one', '{n} pennies, if you can still find them', 'もう作られない1セント硬貨{n}枚分', 99),
  thing(0.02, 'one sheet of printer paper', '{n} sheets of printer paper', 'コピー用紙{n}枚分', 99),
  thing(0.11, 'one second of a lawyer’s time', '{n} seconds of a lawyer’s time', '弁護士に相談{n}秒分', 59),
  thing(0.12, 'the power for one load of laundry', 'the power for {n} loads of laundry', '洗濯{n}回分の電気代'),
  thing(0.25, 'one gumball', '{n} gumballs', 'ガムボール{n}個分'),
  thing(0.25, 'one banana', '{n} bananas', 'バナナ{n}本分'),
  thing(0.35, 'one egg', '{n} eggs', '卵{n}個分'),
  thing(0.4, 'one pack of instant ramen', '{n} packs of instant ramen', '袋ラーメン{n}袋分'),
  thing(1, 'one rubber duck to debug with', '{n} rubber ducks to debug with', 'デバッグ用のアヒル{n}羽分'),
  thing(1.3, 'one convenience store onigiri', '{n} convenience store onigiri', 'コンビニのおにぎり{n}個分'),
  thing(1.5, 'one Costco hot dog, drink included', '{n} Costco hot dogs, drinks included', 'コストコのホットドッグ{n}本分'),
  thing(1.67, 'one minute of a senior engineer', '{n} minutes of a senior engineer', 'ベテランエンジニアの作業{n}分ぶん', 59),
  thing(3, 'one ride on the New York subway', '{n} rides on the New York subway', 'ニューヨークの地下鉄{n}回分'),
  thing(5.5, 'one oat milk latte', '{n} oat milk lattes', 'オーツミルクラテ{n}杯分'),
  thing(6, 'one bubble tea', '{n} bubble teas', 'タピオカミルクティー{n}杯分'),
  thing(7.25, 'one hour of US minimum wage', '{n} hours of US minimum wage', 'アメリカの最低賃金{n}時間分'),
  thing(12, 'one more domain you will never use', '{n} more domains you will never use', '使う予定のないドメイン{n}個分'),
  thing(14, 'one cinema ticket, no popcorn', '{n} cinema tickets, no popcorn', '映画のチケット{n}枚分、ポップコーンは別'),
  thing(16, 'one bowl of proper ramen', '{n} bowls of proper ramen', 'お店のラーメン{n}杯分'),
  thing(20, 'one month of Claude Pro', '{n} months of Claude Pro', 'Claude Pro {n}か月分'),
  thing(25, 'one medium-sized plushie', '{n} medium-sized plushies', '中くらいのぬいぐるみ{n}個分'),
  thing(50, 'one full tank of gas', '{n} full tanks of gas', 'ガソリン満タン{n}回分'),
  thing(70, 'one new game you will not finish', '{n} new games you will not finish', 'たぶんクリアしない新作ゲーム{n}本分'),
  thing(99, 'one year as an Apple developer', '{n} years as an Apple developer', 'Appleの開発者登録{n}年分'),
  thing(120, 'one very loud keyboard', '{n} very loud keyboards', '打鍵音の大きいキーボード{n}台分'),
  thing(200, 'one month of Claude Max', '{n} months of Claude Max', 'Claude Max {n}か月分'),
  thing(500, 'one game console', '{n} game consoles', 'ゲーム機{n}台分'),
  thing(900, 'one chair your back deserves', '{n} chairs your back deserves', '腰にやさしい椅子{n}脚分'),
  thing(1000, 'one round trip to Tokyo', '{n} round trips to Tokyo', '東京までの往復航空券{n}枚分'),
  thing(3500, 'one month of San Francisco rent', '{n} months of San Francisco rent', 'サンフランシスコの家賃{n}か月分', 1000),
]

const MOST = 24

/* What `usd` is enough for, the same thing until the cost has grown by about a fifth. `seed` gives
   each session its own order, and `fits` says whether there is room for a line. */
export function worth(usd: number, seed: number, lang: Lang, fits: (text: string) => boolean = () => true): string {
  if (usd < 0.01) {
    return lang === 'ja' ? 'まだほぼゼロ' : 'absolutely nothing'
  }

  const all = THINGS.flatMap(({ usd: price, one, many, ja, most = MOST }) => {
    const exact = usd / price + 1e-9
    const n = Math.floor(exact)
    const text = (lang === 'ja' ? ja : n === 1 ? one : many).replace('{n}', String(n))

    // One with much left over would undersell it: US$1.90 is not "one rubber duck". Under five cents there is little to choose from.
    return n >= 1 && n <= most && (n / exact >= 0.8 || usd < 0.05) ? [text] : []
  })
  const short = all.filter(fits)
  const said = short.length > 0 ? short : all

  return said[(Math.floor(Math.log(usd * 100) * 5.5) + Math.floor(seed / 1000)) % said.length] ?? ''
}
