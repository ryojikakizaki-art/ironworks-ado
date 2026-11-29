"use client"

// Clémence・Élan L の「立体で見る（3D）」ボタンと、その窓。three.js（curved-rail-3d-viewer）は押したときだけ読み込む。
// 窓の作りは rail-3d-button.tsx / elisabeth-3d-button.tsx と同じ（React の state だけで開閉・body 直下へ portal）。

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import dynamic from "next/dynamic"
import { Box, X } from "lucide-react"
import type { CurvedRail3DViewerProps } from "./curved-rail-3d-viewer"

const CurvedRail3DViewer = dynamic(() => import("./curved-rail-3d-viewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-[13px] text-muted-foreground">読み込み中…</div>
  ),
})

interface CurvedRail3DButtonProps extends CurvedRail3DViewerProps {
  label: string // ボタンの文言
  title: string // 窓の見出し
  subtitle: string // 窓の見出しの下（寸法など）
  note?: string // 3D に入っていない・推測の仕様があるときの断り書き
}

export function CurvedRail3DButton({ label, title, subtitle, note, ...viewer }: CurvedRail3DButtonProps) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md border-2 border-gold/60 bg-white px-4 py-3 text-[14px] font-semibold tracking-wider text-foreground transition-colors hover:bg-gold/5"
      >
        <Box className="h-4 w-4 text-gold" aria-hidden />
        {label}
      </button>

      {open && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-0 md:p-6"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex h-full w-full flex-col overflow-hidden bg-white md:h-[82vh] md:max-w-5xl md:rounded-lg md:shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 [padding-top:max(0.75rem,env(safe-area-inset-top))]">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold tracking-wider text-foreground">{title}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                autoFocus
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[#f3f4f6]"
                aria-label="閉じる"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative min-h-0 flex-1">
              <CurvedRail3DViewer {...viewer} />
            </div>
            <p className="border-t border-border bg-white px-4 py-3 text-[13px] leading-relaxed text-muted-foreground [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]">
              {note && <span className="mb-1 block text-foreground">{note}</span>}
              指でなぞると回転、2本指で拡大・移動できます。CGによるイメージです。色や質感は商品写真をご覧ください。
            </p>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
