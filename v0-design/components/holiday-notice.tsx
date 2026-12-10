"use client"

import { useEffect, useState } from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog"

/**
 * トップページの年末年始のお知らせポップアップ（2026-12 蠣﨑さん指示）。
 *
 * - 12/15 を過ぎると、締切側の表示が自動で「受付終了」に変わる
 * - 年始の営業開始日（1/5）になったら自動で出なくなる
 * - 一度閉じたら、そのタブでは再表示しない
 * 翌年も使うときは下の 3 つの定数と、カレンダーの月日を差し替える。
 */
const ORDER_CLOSED_FROM = Date.parse("2026-12-16T00:00:00+09:00") // 12/15 いっぱい受付
const NOTICE_END = Date.parse("2027-01-05T00:00:00+09:00") // 1/5 始業
const STORAGE_KEY = "ado-holiday-2026-seen"

const GOTHIC = { fontFamily: "var(--font-rounded-body), sans-serif" }

function CalendarDate({
  year,
  month,
  day,
  weekday,
  tone,
  stamp,
}: {
  year?: number
  month: number
  day: number
  weekday: string
  tone: "gold" | "dark" | "closed"
  stamp?: string
}) {
  const band = { gold: "bg-[#b8860b]", dark: "bg-[#1a1a1a]", closed: "bg-[#9ca3af]" }[tone]
  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-[0_6px_18px_rgba(0,0,0,0.08)]">
      <div className={`${band} py-1.5 text-center text-white`}>
        {year && <span className="mr-1 text-[13px] font-bold tabular-nums sm:text-[15px]">{year}年</span>}
        <span className="text-[22px] font-bold leading-none tabular-nums sm:text-[26px]">{month}</span>
        <span className="ml-0.5 text-[13px] font-bold sm:text-[15px]">月</span>
      </div>
      <div className={`py-2 text-center ${tone === "closed" ? "text-[#c4c8ce]" : "text-[#1a1a1a]"}`}>
        <div className="text-[84px] font-bold leading-[0.95] tracking-[-0.04em] tabular-nums sm:text-[120px]">
          {day}
        </div>
        <div className="mt-1 text-[13px] font-medium tracking-[0.2em] sm:text-[14px]">{weekday}曜日</div>
      </div>
      {stamp && (
        <div className="absolute inset-x-0 top-1/2 flex justify-center">
          <span className="-rotate-12 rounded border-[3px] border-[#1a1a1a] bg-white/90 px-3 py-1 text-[18px] font-bold tracking-widest text-[#1a1a1a] sm:text-[22px]">
            {stamp}
          </span>
        </div>
      )}
    </div>
  )
}

export function HolidayNotice() {
  const [open, setOpen] = useState(false)
  const [orderClosed, setOrderClosed] = useState(false)

  useEffect(() => {
    const now = Date.now()
    if (now >= NOTICE_END) return
    try {
      if (sessionStorage.getItem(STORAGE_KEY) === "1") return
    } catch {}
    setOrderClosed(now >= ORDER_CLOSED_FROM)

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
          className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 fixed left-1/2 top-1/2 z-[3001] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-[#f3f4f6] shadow-2xl duration-300 focus:outline-none"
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
            手すりの年内のご注文受付は、通常配送・特急配送とも12月15日火曜日まで。新年は2027年1月5日火曜日から営業します。
          </DialogPrimitive.Description>

          <div className="grid grid-cols-2 gap-3 px-4 pt-5 sm:gap-5 sm:px-7 sm:pt-7">
            <div className="flex flex-col items-center text-center">
              <p className="mb-3 flex min-h-[42px] flex-col justify-end text-[13px] font-bold leading-snug text-[#1a1a1a] sm:text-[15px]">
                <span>手すりの年内のご注文</span>
                <span className="text-[#b8860b]">通常・特急配送とも</span>
              </p>
              <CalendarDate
                month={12}
                day={15}
                weekday="火"
                tone={orderClosed ? "closed" : "gold"}
                stamp={orderClosed ? "受付終了" : undefined}
              />
              <p
                className={`mt-3 font-bold ${orderClosed ? "text-[15px] text-[#6b6b6b]" : "text-[22px] text-[#b8860b] sm:text-[26px]"}`}
              >
                {orderClosed ? "受付を終了しました" : "まで"}
              </p>
            </div>

            <div className="flex flex-col items-center text-center">
              <p className="mb-3 flex min-h-[42px] flex-col justify-end text-[13px] font-bold leading-snug text-[#1a1a1a] sm:text-[15px]">
                新年の営業は
              </p>
              <CalendarDate year={2027} month={1} day={5} weekday="火" tone="dark" />
              <p className="mt-3 text-[22px] font-bold text-[#1a1a1a] sm:text-[26px]">から</p>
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
