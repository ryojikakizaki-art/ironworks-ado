"use client"

import { useEffect, useState } from "react"
import { yearEndPhase, type YearEndPhase } from "@/lib/year-end"

/** 期間中かどうか。静的に書き出したページに古い表示が残らないよう、判定はブラウザで行う */
function useYearEndPhase() {
  const [phase, setPhase] = useState<YearEndPhase>(null)
  useEffect(() => setPhase(yearEndPhase(Date.now())), [])
  return phase
}

/** お届け予定日の日付。年末年始の期間だけ赤字、1/5 からは元の色に戻る。 */
export function DeliveryDateText({ children }: { children: React.ReactNode }) {
  const phase = useYearEndPhase()
  return <span className={`font-medium ${phase ? "text-[#d11a1a]" : "text-foreground"}`}>{children}</span>
}

/**
 * 商品ページの年末年始のお知らせ。1/5 からは自動で消える。
 * showDeadline: 年内発送の締切を出すか。納期10営業日・特急5営業日で買える手すりだけ true。
 */
export function YearEndNotice({ showDeadline = true }: { showDeadline?: boolean }) {
  const phase = useYearEndPhase()
  if (!phase) return null

  return (
    <div className="text-[14px] leading-relaxed text-muted-foreground">
      <p className="font-medium text-foreground">年末年始のお知らせ</p>
      {showDeadline &&
        (phase === "open" ? (
          <p>
            年内発送のご注文は <span className="font-medium text-foreground">12/11（金）まで</span>
          </p>
        ) : (
          <p>年内発送の受付は終了いたしました</p>
        ))}
      <p>
        作業のお休み <span className="font-medium text-foreground">12/26〜1/4</span>
      </p>
      <p>ご注文はお休み中も受け付けております。</p>
    </div>
  )
}
