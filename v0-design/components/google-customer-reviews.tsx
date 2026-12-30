"use client"

import { useEffect, useRef } from "react"
import { addBusinessDays, formatDateISO } from "@/lib/business-days"

// Google カスタマーレビューの同意画面（決済完了ページ専用）。
// お客様が「はい」を選ぶと、お届け予定日の後に Google からアンケートのメールが届く。
// 仕様: https://support.google.com/merchants/answer/7106244
//
// - 画面は Google の iframe が body 直下に自分で出す。React の DOM には触れない。
// - 失敗しても注文完了の表示には影響させない（読み込めなければ何も出ないだけ）。

const MERCHANT_ID = 5326404785
const SCRIPT_ID = "google-customer-reviews"

interface SurveyOptIn {
  render: (options: Record<string, unknown>) => void
}
declare global {
  interface Window {
    gapi?: { load: (name: string, callback: () => void) => void; surveyoptin?: SurveyOptIn }
    ___gcfg?: { lang?: string }
    renderOptIn?: () => void
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number)
  return formatDateISO(new Date(y, m - 1, d + days))
}

/**
 * アンケートの基準になるお届け予定日（YYYY-MM-DD）。
 * 品物が届く前にアンケートが届かないよう、配送の幅（発送から最長 3 日ほど）を見込んで遅い側にする。
 */
export function surveyDeliveryDate(metadata: Record<string, string>, createdSec: number): string {
  const preferred = metadata.preferred_arrival_date
  if (preferred && ISO_DATE.test(preferred)) return preferred
  const estimate = metadata.arrival_estimate
  if (estimate && ISO_DATE.test(estimate)) return addDays(estimate, 3)
  // 納期のメタデータがない小物（レンジフードフック等）: 3 営業日で発送 ＋ 配送 3 日
  return addDays(formatDateISO(addBusinessDays(new Date(createdSec * 1000), 3)), 3)
}

export function GoogleCustomerReviews({
  orderId,
  email,
  deliveryDate,
}: {
  orderId: string
  email: string
  deliveryDate: string
}) {
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current || document.getElementById(SCRIPT_ID)) return
    startedRef.current = true

    window.___gcfg = { ...window.___gcfg, lang: "ja" }
    window.renderOptIn = () => {
      window.gapi?.load("surveyoptin", () => {
        window.gapi?.surveyoptin?.render({
          merchant_id: MERCHANT_ID,
          order_id: orderId,
          email,
          delivery_country: "JP",
          estimated_delivery_date: deliveryDate,
          // 注文内容の確認を隠しにくい右下に出す
          opt_in_style: "BOTTOM_RIGHT_DIALOG",
        })
      })
    }

    const script = document.createElement("script")
    script.id = SCRIPT_ID
    script.src = "https://apis.google.com/js/platform.js?onload=renderOptIn"
    script.async = true
    document.body.appendChild(script)
  }, [orderId, email, deliveryDate])

  return null
}
