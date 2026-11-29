// Élisabeth（直階段）の手すりの形の計算。参考価格シミュレーターの側面図（rail-price-simulator.tsx）と
// 立体表示（elisabeth-3d-viewer.tsx）が同じ曲線を使うよう、ここに一本化している（2026-11-29 切り出し・
// 計算の中身は 2026-07 に蠣﨑さんと詰めた側面図のものをそのまま移した）。
//
// 座標は mm（y 上向き・床 = 0）。x = 0 が 1段目の段鼻、x = W が最上段の段鼻。
// 手すりは段鼻ラインの RAIL_H 上を通り、両端は水平に近く曲がる。

import { getZakinPositions } from "@/lib/drawing-modal/rene-constants"

/** 段鼻から手すり中心までの高さ */
export const RAIL_H = 800

// レール本体の曲線プロファイル。蠣﨑さんの言語化仕様（2026-07-16）:
// 「登り始めは少しきつめに上がり、その後山なりに緩やかに曲がり、
//   中央座金を中心として下弓なりになり、上がりきり付近でエンド部が
//   水平近くになるように少しきつめに下がり、エンドに綺麗につながる（登りと逆）」
// を、斜め区間の弦からの偏差（弦長比 %）として等間隔 33 点で表現したもの
// （生成 = ado作業ファイル/elisabeth-simulator-curve/spec_profile.py）。
// 8 回の正弦波近似がすべて不合格だった後、この言語化仕様ベースで初めて
// 「ほぼ良い」の評価を得た形（2026-07-16 蠣﨑さん確認済み）。
const WAVE_PROFILE_PCT = [
  0, 0.39, 0.75, 1.07, 1.33, 1.51, 1.59, 1.57, 1.41, 1.11, 0.7, 0.24, -0.23,
  -0.66, -1.0, -1.22, -1.3, -1.22, -1.0, -0.66, -0.23, 0.24, 0.7, 1.11, 1.41,
  1.57, 1.59, 1.51, 1.33, 1.07, 0.75, 0.39, 0,
]
// 偏差の倍率（1 = 仕様どおり。プレビューでの見た目調整用ノブ）
const WAVE_SCALE = 1
// 両端の曲がりの丸み（移動平均フィレットの半径感 mm）。「きつめ」だが折れない程度
const FILLET_MM = 160
// レール中心線のサンプリング間隔 (mm)
const SAMPLE_MM = 25

export interface ElisabethRailInput {
  /** 1段目〜最上段の段鼻の水平距離 */
  W: number
  /** 床〜最上段の高さ */
  H: number
  /** 蹴上 */
  riser: number
  /** 下側エンド部（1段目の段鼻〜唐草の先端） */
  RB: number
  /** 上側エンド部（最上段の段鼻〜唐草の先端） */
  RT: number
  /** 手すり全長（座金の配置に使う） */
  L: number
  zakinCount: number
  /**
   * 唐草の水平張り出し（ネック〜ループの先端）。側面図は見やすさのため実寸の 1.6 倍で描くので
   * その倍率込みの値を、立体表示は実寸の値を渡す
   */
  reachBottom: number
  reachTop: number
}

export interface ElisabethRail {
  /** 下側エンドの先端・1段目の段鼻・最上段の段鼻・上側エンドの先端の x */
  x0: number
  x1: number
  x2: number
  x3: number
  /** 下側・上側の水平部の高さ */
  yb: number
  yt: number
  /** 唐草が付く取付ネックの x（下側・上側） */
  neckXb: number
  neckXt: number
  /** 手すりの中心線（下側ネック → 上側の端）。移動平均でならした後の点列 */
  pts: { x: number; y: number }[]
  /** 座金が付く手すり上の点（折れ線＋揺らぎ）と、折れ線の法線（手すりの下側） */
  zakin: { x: number; y: number; nx: number; ny: number }[]
}

export function buildElisabethRail({ W, H, riser, RB, RT, L, zakinCount, reachBottom, reachTop }: ElisabethRailInput): ElisabethRail {
  const x1 = 0 // 1段目の段鼻 x
  const x2 = W // 最上段の段鼻 x
  const yb = riser + RAIL_H // 下側水平部の高さ
  const yt = H + RAIL_H // 上側水平部の高さ
  const x0 = x1 - RB
  const x3 = x2 + RT

  // 手すり: 水平部 → 斜め区間（言語化仕様の揺らぎ） → 水平部 を細かい
  // 折れ線でサンプリングし、全体を移動平均でならして角に自然なフィレット
  // （きつめだが折れない曲がり）を作る。Q ベジェ + 正弦の合成では実物の
  // 非対称な流れを再現できなかったため、実測プロファイルベースに刷新
  // （2026-07-16。経緯は WAVE_PROFILE_PCT のコメント参照）
  const diagLen = Math.hypot(W, H - riser)
  const unx = -(H - riser) / diagLen // 斜め区間の上向き法線
  const uny = W / diagLen
  const devAt = (s: number) => {
    // s: 斜め区間の進行率 0..1 → 弦からの偏差 mm（上向き正・線形補間）
    const f = Math.min(Math.max(s, 0), 1) * (WAVE_PROFILE_PCT.length - 1)
    const i = Math.floor(f)
    const j = Math.min(i + 1, WAVE_PROFILE_PCT.length - 1)
    const pct = WAVE_PROFILE_PCT[i] + (WAVE_PROFILE_PCT[j] - WAVE_PROFILE_PCT[i]) * (f - i)
    return (pct / 100) * diagLen * WAVE_SCALE
  }
  // レール直線部が実際に終わる取付ネック位置。x0・x3 は「エンドの先端＝ループの端」で、
  // 唐草の水平張り出し（reach）ぶん内側にネックが入る（2026-07-22 蠣﨑さん指示）。
  // 下側ネックの水平位置（先端から段鼻側へ）。唐草は実物の大きさが決まっていて
  // 張り出しより短くはできないため、下側エンドをそれ未満にするとネックが段鼻より
  // 階段側（内側）へ入ってしまう。そのまま描くとレールが段鼻で折り返し、唐草だけが
  // 手すりから離れて見える（2026-07-27 蠣﨑さん報告「下側エンドを0に近づけると手すりから外れる」）。
  // ネックは段鼻より内側へは入れず、唐草は必ず手すりの端につながるようにする
  const neckXb = Math.min(x0 + reachBottom, x1)
  const neckXt = x3 - reachTop // 上側ネック
  const railEndX = Math.max(neckXt, x2)

  const raw: Array<{ x: number; y: number }> = []
  // 下側の水平部＝ネック(neckXb)から段鼻(x1)まで、常に高さ yb（水平）でつなぐ。
  // ネックは段鼻より内側へ入らないよう上でクランプ済みなので、必ず左→右の一方向に
  // 進む（折り返さない）。下側エンドが唐草の張り出しより短いときは水平部が 0 になり、
  // 唐草が段鼻の位置で手すりの端に直接つながる
  // （2026-07-22 蠣﨑さん指示: エンドの角度は変えず、手すりとは必ず緩やかに水平でつなぐ）
  for (let x = neckXb; x < x1; x += SAMPLE_MM) raw.push({ x, y: yb })
  const diagSteps = Math.ceil(diagLen / SAMPLE_MM)
  for (let i = 0; i <= diagSteps; i++) {
    const s = i / diagSteps
    const off = devAt(s)
    raw.push({ x: x1 + W * s + unx * off, y: yb + (H - riser) * s + uny * off })
  }
  for (let d = SAMPLE_MM; d <= railEndX - x2; d += SAMPLE_MM) raw.push({ x: x2 + d, y: yt })
  if (raw[raw.length - 1].x < railEndX) raw.push({ x: railEndX, y: yt })
  const win = Math.round(FILLET_MM / SAMPLE_MM)
  // 両端の外側に水平の仮想点を足してから移動平均する。端で窓を縮める方式だと
  // 「コーナーに引かれて下がる→接続点で戻る」浅い凹みがエンド手前に出るため
  // （2026-07-16 蠣﨑さん指摘: 最後の山からエンドの間が凹む）。下側はネック(neckXb)から
  // 外側へ水平に延長（エンドの接線＝水平を保つ）
  const padded = [
    ...Array.from({ length: win }, (_, k) => ({ x: neckXb - (win - k) * SAMPLE_MM, y: yb })),
    ...raw,
    ...Array.from({ length: win }, (_, k) => ({ x: railEndX + (k + 1) * SAMPLE_MM, y: yt })),
  ]
  const pts = raw.map((_, i) => {
    let sx = 0
    let sy = 0
    for (let k = i; k <= i + 2 * win; k++) {
      sx += padded[k].x
      sy += padded[k].y
    }
    return { x: sx / (2 * win + 1), y: sy / (2 * win + 1) }
  })

  // 座金: 手すりに沿った距離 → 折れ線（水平/斜め/水平）上の位置と法線方向
  const segs = [
    { len: RB, from: { x: x0, y: yb }, dir: { x: 1, y: 0 } },
    { len: diagLen, from: { x: x1, y: yb }, dir: { x: W / diagLen, y: (H - riser) / diagLen } },
    { len: RT, from: { x: x2, y: yt }, dir: { x: 1, y: 0 } },
  ]
  const totalLen = segs.reduce((s, seg) => s + seg.len, 0)
  const pointAt = (dist: number) => {
    let d = Math.min(Math.max(dist, 0), totalLen)
    for (const seg of segs) {
      if (d <= seg.len) {
        return {
          x: seg.from.x + seg.dir.x * d,
          y: seg.from.y + seg.dir.y * d,
          // 法線（手すりの下側・進行方向の右手）
          nx: seg.dir.y,
          ny: -seg.dir.x,
        }
      }
      d -= seg.len
    }
    const last = segs[segs.length - 1]
    return { x: last.from.x + last.dir.x * last.len, y: last.from.y, nx: 0, ny: -1 }
  }
  // 座金は「先端」基準の arc 距離（0〜L）で自動配置されるが、両端の reach 分は
  // 唐草装飾の領域でレールが無いため、端の座金がループの上に乗らないようネック位置
  // までクランプする（本数＝価格は不変・位置は目安）
  // 斜め区間の座金はレールの揺らぎに追従させる（arc 距離 → プロファイル s へ変換）
  const zakin = getZakinPositions(L, zakinCount).map((rawPos) => {
    const pos = Math.min(Math.max(rawPos, reachBottom), totalLen - reachTop)
    const p = pointAt(pos)
    const dOnDiag = pos - RB // 斜めセグメント内の距離（負なら水平部）
    if (dOnDiag > 0 && dOnDiag < diagLen) {
      const off = devAt(dOnDiag / diagLen)
      p.x += unx * off
      p.y += uny * off
    }
    return p
  })

  return { x0, x1, x2, x3, yb, yt, neckXb, neckXt, pts, zakin }
}
