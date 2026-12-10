"use client"

import { useEffect, useState } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog"
import { yearEndPhase } from "@/lib/year-end"

/**
 * トップページの年末年始のお知らせポップアップ（2026-12 蠣﨑さん指示）。
 * 伝えること: 年内発送の締切 / 作業のお休み期間 / ご注文はお休み中も受け付けていること。
 *
 * - 締切を過ぎると「受付終了」の表示に自動で変わる（日付は lib/year-end.ts）
 * - 作業再開日（1/5）になったら自動で出なくなる
 * - 一度閉じたら、そのタブでは再表示しない
 */
const STORAGE_KEY = "ado-holiday-2026-seen"

const GOTHIC = { fontFamily: "var(--font-rounded-body), sans-serif" }

function CalendarDate({
  year,
  month,
  day,
  weekday,
}: {
  year: number
  month: number
  day: number
  weekday: string
}) {
  return (
    <div className="w-full overflow-hidden rounded-xl border border-[#e5e7eb] bg-white text-center shadow-[0_6px_18px_rgba(0,0,0,0.08)]">
      <div className="bg-[#1a1a1a] py-1 text-white">
        <span className="mr-1 text-[12px] font-bold tabular-nums">{year}年</span>
        <span className="text-[19px] font-bold leading-none tabular-nums">{month}</span>
        <span className="ml-0.5 text-[12px] font-bold">月</span>
      </div>
      <div className="py-1.5 text-[#1a1a1a]">
        <div className="text-[56px] font-bold leading-[0.95] tracking-[-0.04em] tabular-nums sm:text-[76px]">{day}</div>
        <div className="mt-0.5 text-[12px] font-medium tracking-[0.2em]">{weekday}曜日</div>
      </div>
    </div>
  )
}

export function HolidayNotice() {
  const [open, setOpen] = useState(false)
  const [orderClosed, setOrderClosed] = useState(false)

  useEffect(() => {
    const phase = yearEndPhase(Date.now())
    if (!phase) return
    try {
      if (sessionStorage.getItem(STORAGE_KEY) === "1") return
    } catch {}
    setOrderClosed(phase === "closed")

    // 初回訪問のロゴ演出（IntroSplash）が消えてから開く。DOM は読むだけで操作しない。
    let timer = window.setTimeout(function waitForSplash() {
      if (document.querySelector(".ado-splash")) {
        timer = window.setTimeout(waitForSplash, 300)
        return
      }
      setOpen(true)
    }, 800)
    return () => window.clearTimeout(timer)
  }, [])

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) {
      try {
        sessionStorage.setItem(STORAGE_KEY, "1")
      } catch {}
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogPortal>
        {/* ヘッダー（z-index 2000）より手前に出す */}
        <DialogOverlay className="z-[3000] bg-black/60" />
        <DialogPrimitive.Content
          style={GOTHIC}
          className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 fixed left-1/2 top-1/2 z-[3001] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-[#f3f4f6] shadow-2xl duration-300 focus:outline-none"
        >
          <div className="bg-[#1a1a1a] px-12 py-4 text-center text-white sm:py-5">
            <DialogPrimitive.Title className="text-[20px] font-bold tracking-[0.12em] sm:text-[24px]">
              年末年始のお知らせ
            </DialogPrimitive.Title>
          </div>
          <DialogPrimitive.Close
            aria-label="閉じる"
            className="absolute right-3 top-3 rounded-full p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white sm:top-4"
          >
            <XIcon className="size-5" />
          </DialogPrimitive.Close>

          <DialogPrimitive.Description className="sr-only">
            年内発送のご注文は12月11日金曜日まで。作業のお休みは12月26日から2027年1月4日までです。ご注文はお休み中も受け付けております。
          </DialogPrimitive.Description>

          <div className="space-y-4 px-4 pt-4 sm:px-7 sm:pt-6">
            {/* 1. 年内発送の締切 */}
            {orderClosed ? (
              <div className="rounded-xl bg-[#9ca3af] px-3 py-4 text-center text-white">
                <p className="text-[17px] font-bold">年内発送の受付は終了いたしました</p>
                <p className="mt-1 text-[13px]">これからのご注文は年明けの発送となります</p>
              </div>
            ) : (
              <div className="rounded-xl bg-[#b8860b] px-3 py-3 text-center text-white">
                <p className="text-[15px] font-bold">年内発送のご注文は</p>
                <p className="flex items-baseline justify-center gap-1.5 font-bold">
                  <span className="text-[68px] leading-none tracking-[-0.03em] tabular-nums sm:text-[84px]">12/11</span>
                  <span className="text-[17px]">（金）まで</span>
                </p>
                <p className="mt-1 text-[12px] font-medium">通常・特急配送とも</p>
              </div>
            )}

            {/* 2. 作業のお休み */}
            <div>
              <p className="mb-2 text-center text-[16px] font-bold tracking-[0.1em] text-[#1a1a1a]">作業のお休み</p>
              <div className="flex items-center gap-2 sm:gap-3">
                <CalendarDate year={2026} month={12} day={26} weekday="土" />
                <span className="text-[24px] font-bold text-[#1a1a1a]">〜</span>
                <CalendarDate year={2027} month={1} day={4} weekday="月" />
              </div>
            </div>

            {/* 3. 注文はいつでもできる */}
            <div className="rounded-xl border-2 border-[#b8860b] bg-white px-3 py-2.5 text-center">
              <p className="text-[15px] font-bold text-[#1a1a1a] sm:text-[17px]">ご注文はお休み中も受け付けております</p>
              <p className="mt-0.5 text-[12px] text-[#6b6b6b] sm:text-[13px]">作業は1月5日（火）より再開いたします</p>
            </div>
          </div>

          <div className="px-4 pb-5 pt-4 sm:px-7 sm:pb-7 sm:pt-5">
            <DialogPrimitive.Close className="w-full rounded-full border border-[#1a1a1a] bg-white py-3 text-[14px] font-bold tracking-[0.2em] text-[#1a1a1a] transition-colors hover:bg-[#1a1a1a] hover:text-white">
              閉じる
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}
