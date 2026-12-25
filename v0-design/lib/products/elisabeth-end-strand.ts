// Élisabeth の側面図で、唐草エンドを手すりの端からひと続きに描くための計算（2026-12-25）。
//
// 以前は写真からなぞった絵を手すりの端に「貼り付けて」いたため、
//   1. 絵だけを数度傾けていて、つなぎ目に角と隙間ができる
//   2. 手すりの線はならし処理で端の高さが変わるのに、絵は処理前の高さに置いていて段になる
//   3. B は棒が交差する手前で絵が切れていて、手すりへの巻きつきが無い
// という見え方になっていた（蠣﨑さん指摘）。ここでは唐草の形は変えずに、
// 手すりの線の端のほうを唐草の付け根の位置と向きへなめらかに寄せてから、続けて描く。

import { END_STRAND, END_STRAND_WRAP } from "@/lib/products/elisabeth-end-strand-data"
import { buildElisabethRail, type ElisabethRailInput } from "@/lib/products/elisabeth-rail-geometry"

type P = { x: number; y: number }

export interface EndShapeInput {
  id: string
  /** 手すりの中心線 (mm・y 上向き)。必ず「手すりの端 → 内側」の順に渡す */
  rail: P[]
  /** 外向き: 下側エンド -1 / 上側エンド 1 */
  outward: 1 | -1
  /** 実寸に対する倍率 */
  factor: number
  /** 唐草の先端側を下げる角度 (度) */
  tiltDeg: number
  /** つなぎ目を一つの弧にしたときの、唐草側のずれ (mm)。引数は手すりの端から外へ進んだ距離 (mm) */
  shift?: (d: number) => P
}

export interface EndShape {
  /** 手すりより先に（後ろに）描く棒 */
  behind: P[][]
  /** 手すりから続く本体 */
  main: P[]
  /** 手すりの後に（手前に）描く棒 */
  front: P[] | null
  /** 手前の棒の両脇の線（後ろとの境を見せる。棒を横切る向きには引かない） */
  frontEdges: P[][]
  /** 前後が分かるよう、後ろの棒との境に細い線を入れる手すりの区間（輪郭） */
  overlap: P[] | null
  /** 先端の x (mm) */
  tipX: number
}

/** 手すりの端を唐草の向きへ寄せる区間の長さ (mm) */
const EASE_MM = 260
/** つなぎ目に隙間が出ないよう、手すり側へ重ねる長さ (実寸 mm) */
const LAP_MM = 8

/** 手すりの端から内側へ dist 進んだ点と、内側へ向かう単位ベクトル */
export function railAt(rail: P[], dist: number) {
  let d = Math.max(dist, 0)
  for (let i = 1; i < rail.length; i++) {
    const dx = rail[i].x - rail[i - 1].x
    const dy = rail[i].y - rail[i - 1].y
    const len = Math.hypot(dx, dy)
    if (len === 0) continue
    if (d <= len || i === rail.length - 1) {
      const t = Math.min(d / len, 1)
      // 折れ線の継ぎ目で向きが飛ばないよう、前後の点から向きを取る
      const a = rail[Math.max(i - 2, 0)]
      const b = rail[Math.min(i + 1, rail.length - 1)]
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
      return { x: rail[i - 1].x + dx * t, y: rail[i - 1].y + dy * t, tx: (b.x - a.x) / l, ty: (b.y - a.y) / l }
    }
    d -= len
  }
  return { x: rail[0].x, y: rail[0].y, tx: 1, ty: 0 }
}

/** 中心線＋半径 → 両脇の線 */
function sides(pts: (P & { r: number })[]): [P[], P[]] {
  const left: P[] = []
  const right: P[] = []
  pts.forEach((p, i) => {
    const a = pts[Math.max(i - 1, 0)]
    const b = pts[Math.min(i + 1, pts.length - 1)]
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const nx = -(b.y - a.y) / l
    const ny = (b.x - a.x) / l
    left.push({ x: p.x + nx * p.r, y: p.y + ny * p.r })
    right.push({ x: p.x - nx * p.r, y: p.y - ny * p.r })
  })
  return [left, right]
}

/** 中心線＋半径 → 輪郭（roundEnd なら先端を丸く閉じる） */
function outline(pts: (P & { r: number })[], roundEnd: boolean): P[] {
  const [left, right] = sides(pts)
  const cap: P[] = []
  if (roundEnd) {
    const e = pts[pts.length - 1]
    const s = left[left.length - 1]
    const a0 = Math.atan2(s.y - e.y, s.x - e.x)
    for (let k = 1; k < 8; k++) {
      const a = a0 - (Math.PI * k) / 8
      cap.push({ x: e.x + Math.cos(a) * e.r, y: e.y + Math.sin(a) * e.r })
    }
  }
  return [...left, ...cap, ...right.reverse()]
}

/**
 * 手すりの端を、唐草の付け根（at・向き dir）へなめらかにつなぎ直す。
 * rail は「端 → 内側」の順。EASE_MM より内側の形（承認済みの揺らぎ）は変えない
 */
function easeRailEnd(rail: P[], at: P, dir: P): P[] {
  const q = railAt(rail, EASE_MM)
  const c = Math.hypot(q.x - at.x, q.y - at.y)
  const head: P[] = []
  const n = 24
  for (let k = 0; k < n; k++) {
    const t = k / n
    const h1 = 2 * t ** 3 - 3 * t ** 2 + 1
    const h2 = t ** 3 - 2 * t ** 2 + t
    const h3 = -2 * t ** 3 + 3 * t ** 2
    const h4 = t ** 3 - t ** 2
    head.push({
      x: h1 * at.x + h2 * c * dir.x + h3 * q.x + h4 * c * q.tx,
      y: h1 * at.y + h2 * c * dir.y + h3 * q.y + h4 * c * q.ty,
    })
  }
  let d = 0
  let i = 1
  for (; i < rail.length; i++) {
    d += Math.hypot(rail[i].x - rail[i - 1].x, rail[i].y - rail[i - 1].y)
    if (d > EASE_MM + 1) break
  }
  return [...head, { x: q.x, y: q.y }, ...rail.slice(i)]
}

/** 「端 → 内側」の順の線を、端から len だけ切り詰める */
function trimRail(rail: P[], len: number): P[] {
  if (len <= 0) return rail
  let d = 0
  for (let i = 1; i < rail.length; i++) {
    d += Math.hypot(rail[i].x - rail[i - 1].x, rail[i].y - rail[i - 1].y)
    if (d > len) {
      const q = railAt(rail, len)
      return [{ x: q.x, y: q.y }, ...rail.slice(i)]
    }
  }
  return rail
}

/** 登り切りの山と唐草を一つの弧にする区間: 手すり側の最短・最長 (mm) と、唐草側 (実寸 mm) */
const ARC_RAIL_MIN_MM = 260
const ARC_RAIL_MAX_MM = 900
const ARC_END_MM = 65

/**
 * 手すりの山から唐草の入口までを、曲がり具合が途切れない一つの弧にする（登り切り側）。
 * 端どうしの向きをそろえるだけだと、つなぎ目だけ真っすぐになって谷に見える（2026-12-25 蠣﨑さん指摘）。
 * 区間の両端で「向き」と「曲がり具合」の両方を元の線に合わせ、向きをなめらかに変えていく。
 * 弧を始める位置は、山の高さが topY（決めた手すりの高さ）になるように選ぶ。
 * rail は「端 → 内側」の順
 */
function arcIntoEnd(id: string, rail: P[], outward: 1 | -1, factor: number, tiltDeg: number, topY: number) {
  let lo = ARC_RAIL_MIN_MM
  const total = rail.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - rail[i].x, p.y - rail[i].y), 0)
  let hi = Math.min(ARC_RAIL_MAX_MM, total * 0.6)
  let best = arcFrom(id, rail, outward, factor, tiltDeg, ARC_RAIL_MIN_MM)
  // 早く曲げ始めるほど山は低くなる
  if (best.crestY > topY) {
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2
      best = arcFrom(id, rail, outward, factor, tiltDeg, mid)
      if (best.crestY > topY) lo = mid
      else hi = mid
    }
  }
  return best
}

function arcFrom(id: string, rail: P[], outward: 1 | -1, factor: number, tiltDeg: number, railLen: number) {
  const STEP = 5
  const data = END_STRAND[id]
  if (!data) return { rail, shift: undefined, crestY: -Infinity }
  const a = (-tiltDeg * Math.PI) / 180
  const strand: P[] = []
  for (let i = 0; i < data.length && data[i] * factor < ARC_END_MM * factor + 60; i += 3) {
    if (i > 0 && data[i] < data[i - 3]) break
    const x = data[i] * factor
    const y = data[i + 1] * factor
    strand.push({ x: rail[0].x + outward * (x * Math.cos(a) - y * Math.sin(a)), y: rail[0].y + x * Math.sin(a) + y * Math.cos(a) })
  }
  const lenB = ARC_END_MM * factor
  /** 元の線。d = 手すりの端からの距離（マイナス = 内側）。外向きに見た座標 */
  const old = (d: number) => {
    const q = d < 0 ? railAt(rail, -d) : railAt(strand, d)
    return { x: q.x * outward, y: q.y }
  }
  const angle = (d: number, w = 25) => {
    const p = old(d - w)
    const q = old(d + w)
    return Math.atan2(q.y - p.y, q.x - p.x)
  }
  const bend = (d: number) => (angle(d + 25) - angle(d - 25)) / 50
  const t0 = angle(-railLen)
  const t1 = angle(lenB)
  const from = old(-railLen)
  const neckX = old(0).x
  /** 長さ arcLen（手すりの端まで）の弧を引く */
  const draw = (arcLen: number) => {
    const len = arcLen + lenB
    const n = Math.round(len / STEP)
    const step = len / n
    const mean = (t1 - t0) / len
    // 曲がる向きが途中で反転しないよう、両端の曲がり具合は平均の 0〜3 倍に収める
    const limit = (k: number) => (mean === 0 ? 0 : mean * Math.min(Math.max(k / mean, 0), 3))
    const k0 = limit(bend(-railLen)) * len
    const k1 = limit(bend(lenB)) * len
    const pts: P[] = [from]
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const h =
        (2 * t ** 3 - 3 * t ** 2 + 1) * t0 + (t ** 3 - 2 * t ** 2 + t) * k0 + (-2 * t ** 3 + 3 * t ** 2) * t1 + (t ** 3 - t ** 2) * k1
      pts.push({ x: pts[i].x + Math.cos(h) * step, y: pts[i].y + Math.sin(h) * step })
    }
    /** d = 手すりの端からの距離（マイナス = 内側） */
    const arc = (d: number) => {
      const f = Math.min(Math.max((d + arcLen) / step, 0), n)
      const i = Math.min(Math.floor(f), n - 1)
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * (f - i), y: pts[i].y + (pts[i + 1].y - pts[i].y) * (f - i) }
    }
    return { pts, arc, arcLen }
  }
  // 手すりの端の左右の位置が変わらない長さを探す
  let lo = railLen * 0.6
  let hi = railLen * 1.6
  let cur = draw(railLen)
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2
    cur = draw(mid)
    if (cur.arc(0).x > neckX) hi = mid
    else lo = mid
  }
  const { pts, arc, arcLen } = cur
  const shift = (d: number) => {
    const c = Math.min(Math.max(d, 0), lenB)
    const p = arc(c)
    const q = old(c)
    return { x: (p.x - q.x) * outward, y: p.y - q.y }
  }
  const head: P[] = []
  for (let d = 0; d < arcLen; d += STEP) {
    const p = arc(-d)
    head.push({ x: p.x * outward, y: p.y })
  }
  let d = 0
  let i = 1
  for (; i < rail.length; i++) {
    d += Math.hypot(rail[i].x - rail[i - 1].x, rail[i].y - rail[i - 1].y)
    if (d > railLen) break
  }
  return { rail: [...head, ...rail.slice(i)], shift, crestY: Math.max(...pts.map((p) => p.y)) }
}

export function buildEndShape({ id, rail, outward, factor, tiltDeg, shift }: EndShapeInput): EndShape | null {
  const data = END_STRAND[id]
  if (!data || rail.length < 2) return null
  const moved = shift?.(0) ?? { x: 0, y: 0 }
  // ずらす前の手すりの端（shift はここからの差）
  const end = { x: rail[0].x - moved.x, y: rail[0].y - moved.y }
  const a = (-tiltDeg * Math.PI) / 180
  const place = (x: number, y: number) => {
    if (x < 0) {
      const p = railAt(rail, -x * factor)
      // 手すりの上側の法線
      const s = p.tx >= 0 ? 1 : -1
      return { x: p.x - p.ty * s * y * factor, y: p.y + p.tx * s * y * factor }
    }
    const lx = (x * Math.cos(a) - y * Math.sin(a)) * factor
    const ly = (x * Math.sin(a) + y * Math.cos(a)) * factor
    const m = shift?.(x * factor) ?? { x: 0, y: 0 }
    return { x: end.x + outward * lx + m.x, y: end.y + ly + m.y }
  }
  const pts: (P & { r: number })[] = []
  for (let i = 0; i < data.length; i += 3) pts.push({ ...place(data[i], data[i + 1]), r: data[i + 2] * factor })
  const lap = [-LAP_MM, -LAP_MM / 2].map((x) => ({ ...place(x, 0), r: 11 * factor }))
  const tipX = pts.reduce((m, p) => (outward > 0 ? Math.max(m, p.x + p.r) : Math.min(m, p.x - p.r)), end.x)

  const wrap = END_STRAND_WRAP[id]
  if (!wrap) return { behind: [], main: outline([...lap, ...pts], true), front: null, frontEdges: [], overlap: null, tipX }

  // 巻きつきのあるエンド: 輪の一番外側で本体と戻りの棒に分け、戻りの棒は手すりの後ろ→手前→後ろの順に重ねる
  const [hi, lo] = wrap
  let turn = 0
  pts.forEach((p, i) => {
    if (i < hi && outward * p.x > outward * pts[turn].x) turn = i
  })
  // 輪は途中で切ると継ぎ目が見えるので、戻りの棒は輪の中ほどから重ねて描く
  const tipS = -data[data.length - 3] * factor
  const zone: (P & { r: number })[] = []
  const over = pts.slice(0, Math.max(Math.round(turn * 0.45), 1)).reverse()
  for (const p of over) zone.push(p)
  for (let s = 0; s <= tipS + 20 * factor; s += 6) zone.push({ ...railAt(rail, s), r: 11 * factor })
  return {
    // 先端は手すりの後ろに隠れる所まで（実物で上にのぞく数mmは、図の縮尺だとごみに見えるため描かない）
    behind: [outline(pts.slice(turn, hi + 2), false), outline(pts.slice(lo - 1, lo + 7), false)],
    main: outline([...lap, ...pts.slice(0, turn + 2)], false),
    front: outline(pts.slice(hi, lo + 1), false),
    frontEdges: sides(pts.slice(hi + 1, lo)),
    overlap: outline(zone, false),
    tipX,
  }
}

/** 唐草の先端側を下げる角度 (度・マイナスは上げる)。下側は 2026-07-15〜19 に蠣﨑さんと決めた値 */
export const END_TILT_BOTTOM_DEG: Record<string, number> = { A: 5, B: 5, C: 0 }
/** 上側（登り切り）。2026-12-25 蠣﨑さん指示「下向きすぎるので、もう少し水平寄りに」で A 1.5 / B 9 / C -5 から変更 */
export const END_TILT_TOP_DEG: Record<string, number> = { A: -7, B: 0, C: -10 }

/**
 * 両端の座金の位置＝手すりの端（唐草の付け根）からの距離 (実寸 mm)。実物写真より。
 * B は支柱が巻きつきのすぐ下から出る。C は渦の先と座金が触れない所
 */
const END_POST_MM: Record<string, number> = { A: 6, B: 92, C: 18 }

export interface SideViewInput extends Omit<ElisabethRailInput, "reachBottom" | "reachTop"> {
  endBottom: string
  endTop: string
  /** 太さと唐草を実寸の何倍で描くか */
  factor: number
}

/** 側面図の手すり一式（本体の線・両端の唐草・座金）。唐草の先端が必ず入力どおりの位置（x0・x3）に来る */
export function buildElisabethSideView({ endBottom, endTop, factor, ...input }: SideViewInput) {
  let reachBottom = 170 * factor
  let reachTop = 170 * factor
  const tiltB = END_TILT_BOTTOM_DEG[endBottom] ?? 0
  const tiltT = END_TILT_TOP_DEG[endTop] ?? 0
  // 上側エンドが短く、手すりの端が最上段の段鼻より内側に入るときに、手すりを切り詰める長さ (mm)
  let trimTop = 0
  const build = () => {
    const g = buildElisabethRail({ ...input, reachBottom, reachTop })
    const rad = Math.PI / 180
    // 下側: 外（左）へ下がる＝内（右）へ上がる ／ 上側: 外（右）へ下がる＝内（左）へ上がる
    let pts = easeRailEnd(g.pts, g.pts[0], { x: Math.cos(tiltB * rad), y: Math.sin(tiltB * rad) })
    // 上側は手すりの山と唐草を一つの弧にする
    const arc = arcIntoEnd(endTop, trimRail([...pts].reverse(), trimTop), 1, factor, tiltT, g.yt)
    pts = [...arc.rail].reverse()
    return { ...g, pts, shiftTop: arc.shift }
  }
  let geo = build()
  let bottom: EndShape | null = null
  let top: EndShape | null = null
  // 形と傾きで先端の張り出しが変わるため、先端が寸法線に合うまで手すりの端の位置を直す
  for (let i = 0; i < 4; i++) {
    bottom = buildEndShape({ id: endBottom, rail: geo.pts, outward: -1, factor, tiltDeg: tiltB })
    top = buildEndShape({ id: endTop, rail: [...geo.pts].reverse(), outward: 1, factor, tiltDeg: tiltT, shift: geo.shiftTop })
    if (i === 3) break
    reachBottom += bottom ? geo.x0 - bottom.tipX : 0
    const over = top ? top.tipX - geo.x3 : 0
    if (geo.neckXt - over < geo.x2) trimTop = Math.max(trimTop + over, 0)
    else reachTop += over
    geo = build()
  }
  // 両端の座金は、ならした後の手すりの線の上に載せ直す
  const zakin = geo.zakin.map((p, i, all) => {
    const isBottom = i === 0
    if (!isBottom && i !== all.length - 1) return p
    const rail = isBottom ? geo.pts : [...geo.pts].reverse()
    const q = railAt(rail, (END_POST_MM[isBottom ? endBottom : endTop] ?? 6) * factor)
    const s = q.tx >= 0 ? 1 : -1
    return { x: q.x, y: q.y, nx: q.ty * s, ny: -q.tx * s }
  })
  return { ...geo, zakin, ends: [bottom, top].filter((e): e is EndShape => e !== null) }
}
