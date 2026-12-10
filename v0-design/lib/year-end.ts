/**
 * 年末年始（2026–2027）のお知らせで使う日付。
 * トップのポップアップと商品ページのお知らせで共通。翌年はここと表示の月日を書き換える。
 * お届け予定日の休業日は lib/business-days.ts の HOLIDAYS に入れる。
 */
const ORDER_CLOSED_FROM = Date.parse("2026-12-12T00:00:00+09:00") // 年内発送の受付は通常・特急とも 12/11 いっぱい
const NOTICE_END = Date.parse("2027-01-05T00:00:00+09:00") // 1/5 作業再開

/** open: 年内発送を受付中 / closed: 受付終了 / null: お知らせを出さない */
export type YearEndPhase = "open" | "closed" | null

export function yearEndPhase(now: number): YearEndPhase {
  if (now >= NOTICE_END) return null
  return now >= ORDER_CLOSED_FROM ? "closed" : "open"
}
