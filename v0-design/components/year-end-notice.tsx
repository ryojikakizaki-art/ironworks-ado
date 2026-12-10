"use client"

import { useEffect, useState } from "react"
import { yearEndPhase, type YearEndPhase } from "@/lib/year-end"

/** 商品ページの「お届け予定日」の下に出す年末年始のお知らせ。1/5 からは自動で消える。 */
export function YearEndNotice() {
  // 静的に書き出したページに古い表示が残らないよう、日付の判定はブラウザで行う
  const [phase, setPhase] = useState<YearEndPhase>(null)
  useEffect(() => setPhase(yearEndPhase(Date.now())), [])
  if (!phase) return null

  return (
    <div className="rounded-md border-l-4 border-gold bg-[#f3f4f6] px-4 py-3 text-foreground">
      <p className="text-[12px] font-bold tracking-[0.15em] text-muted-foreground">年末年始のお知らせ</p>
      {phase === "open" ? (
        <p className="mt-1 text-[15px] font-bold">
          年内発送のご注文は{" "}
          <span className="inline-block whitespace-nowrap">
            <span className="text-[24px] tabular-nums text-gold">12/11</span>（金）まで
          </span>
        </p>
      ) : (
        <p className="mt-1 text-[15px] font-bold">年内発送の受付は終了しました</p>
      )}
      <p className="mt-1 text-[14px]">
        作業のお休み <span className="text-[18px] font-bold tabular-nums">12/26〜1/4</span>
      </p>
      <p className="mt-0.5 text-[13px] text-muted-foreground">ご注文はお休み中も受け付けています。</p>
    </div>
  )
}
