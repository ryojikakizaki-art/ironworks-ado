// 鍛鉄の丸棒を three.js で作るための共通部品（Élisabeth・Clémence・Élan L の 3D 表示で使う）。
//   - sweepGeometry   … 中心線＋半径の点列 → 太さの変わる丸棒（先端は半球で閉じる）
//   - makeHammerMaps  … 鎚目（叩いたくぼみ）の normal / roughness / color テクスチャ
//   - roundBracketGeometry / ovalBracketGeometry … 丸座金＋L 型グースネック支柱、楕円座金＋まっすぐな支柱
// 座標は mm（Y が上）。壁の面が z=0、手前が +z。
// 2026-11-29 elisabeth-3d-viewer.tsx から切り出し（中身は同じ）＋座金を追加。

import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

export type P3 = { x: number; y: number; z: number; r: number }

const RADIAL = 18 // 断面の分割数
export const HAMMER_TILE_MM = 140 // 鎚目テクスチャ 1 枚ぶんの長さ（周方向は 1 周）

/** 中心線＋半径の点列を、太さの変わる丸棒にする（u＝長さ方向 mm、v＝周方向） */
export function sweepGeometry(path: P3[]): THREE.BufferGeometry {
  // 先端は半球で閉じる
  const capped: P3[] = [...path]
  const cap = (atStart: boolean) => {
    const a = atStart ? path[0] : path[path.length - 1]
    const b = atStart ? path[1] : path[path.length - 2]
    const d = new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z).normalize()
    const extra: P3[] = []
    for (let k = 1; k <= 5; k++) {
      const ang = (k / 5) * (Math.PI / 2)
      const off = a.r * Math.sin(ang)
      extra.push({ x: a.x + d.x * off, y: a.y + d.y * off, z: a.z + d.z * off, r: Math.max(a.r * Math.cos(ang), 0.01) })
    }
    if (atStart) capped.unshift(...extra.reverse())
    else capped.push(...extra)
  }
  cap(true)
  cap(false)

  const n = capped.length
  const pos = new Float32Array(n * (RADIAL + 1) * 3)
  const nor = new Float32Array(n * (RADIAL + 1) * 3)
  const uv = new Float32Array(n * (RADIAL + 1) * 2)
  const Z = new THREE.Vector3(0, 0, 1)
  const T = new THREE.Vector3()
  const Nn = new THREE.Vector3()
  const B = new THREE.Vector3()
  const v = new THREE.Vector3()
  let s = 0
  for (let i = 0; i < n; i++) {
    const p = capped[i]
    const a = capped[Math.max(i - 1, 0)]
    const b = capped[Math.min(i + 1, n - 1)]
    T.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize()
    if (i > 0) s += Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z)
    Nn.crossVectors(Z, T)
    if (Nn.lengthSq() < 1e-8) Nn.set(0, 1, 0)
    Nn.normalize()
    B.crossVectors(T, Nn).normalize()
    for (let j = 0; j <= RADIAL; j++) {
      const th = (j / RADIAL) * Math.PI * 2
      v.copy(Nn).multiplyScalar(Math.cos(th)).addScaledVector(B, Math.sin(th))
      const k = i * (RADIAL + 1) + j
      pos[k * 3] = p.x + v.x * p.r
      pos[k * 3 + 1] = p.y + v.y * p.r
      pos[k * 3 + 2] = p.z + v.z * p.r
      nor[k * 3] = v.x
      nor[k * 3 + 1] = v.y
      nor[k * 3 + 2] = v.z
      uv[k * 2] = s / HAMMER_TILE_MM
      uv[k * 2 + 1] = j / RADIAL
    }
  }
  const idx: number[] = []
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < RADIAL; j++) {
      const a = i * (RADIAL + 1) + j
      const b = a + RADIAL + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3))
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3))
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  // 半径が急に変わる所（先端の半球）は法線を作り直したほうが自然
  g.computeVertexNormals()
  return g
}

/**
 * 鎚目（ハンマーで叩いた浅いくぼみの連なり）のテクスチャ。くぼみ 1 つ＝ボロノイの 1 セルで、
 * セルの中心に向かって面が傾く（＝お椀状のくぼみ）＋セルごとにわずかにランダムな傾き。
 * 長さ方向・周方向とも端がつながる（タイルしても継ぎ目が出ない）。
 */
// 画素の計算（約 300 万回の距離計算）は最初に開いたときだけ。2 回目以降は描いた canvas を使い回す
// （テクスチャ＝GPU 側は窓を閉じるたびに手放すので、毎回 canvas から作り直す）
let hammerCanvases: { cn: HTMLCanvasElement; cr: HTMLCanvasElement; cc: HTMLCanvasElement } | null = null

export function makeHammerMaps(): { normal: THREE.CanvasTexture; rough: THREE.CanvasTexture; color: THREE.CanvasTexture } {
  hammerCanvases ??= drawHammerCanvases()
  const { cn, cr, cc } = hammerCanvases
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c)
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 4
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  return { normal: tex(cn, false), rough: tex(cr, false), color: tex(cc, true) }
}

function drawHammerCanvases(): { cn: HTMLCanvasElement; cr: HTMLCanvasElement; cc: HTMLCanvasElement } {
  const TW = 512
  const TH = 256
  // 1 タイル＝長さ HAMMER_TILE_MM × 1 周（22φ で約 69mm）。くぼみは長さ方向に少し長い
  const COLS = 4
  const ROWS = 6
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  const cells: { u: number; v: number; tx: number; ty: number; rough: number; tone: number }[] = []
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      cells.push({
        u: ((c + 0.05 + rnd() * 0.9) / COLS) * TW,
        v: ((r + (c % 2) * 0.5 + 0.1 + rnd() * 0.8) / ROWS) * TH,
        tx: (rnd() - 0.5) * 0.34,
        ty: (rnd() - 0.5) * 0.34,
        rough: 0.42 + rnd() * 0.22,
        tone: 0.9 + rnd() * 0.2,
      })
    }
  }
  const mk = () => {
    const c = document.createElement("canvas")
    c.width = TW
    c.height = TH
    return c
  }
  const cn = mk()
  const cr = mk()
  const cc = mk()
  const dn = cn.getContext("2d")!.createImageData(TW, TH)
  const dr = cr.getContext("2d")!.createImageData(TW, TH)
  const dc = cc.getContext("2d")!.createImageData(TW, TH)
  // 1px あたりの mm（周方向は 22φ の周長で見積もる）
  const mmU = HAMMER_TILE_MM / TW
  const mmV = (Math.PI * 22) / TH
  const DIMPLE = 0.026 // くぼみの深さ感（大きいほど傾きが強い）
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      let best = -1
      let d1 = Infinity
      let d2 = Infinity
      let bdx = 0
      let bdy = 0
      for (let k = 0; k < cells.length; k++) {
        let dx = x - cells[k].u
        let dy = y - cells[k].v
        if (dx > TW / 2) dx -= TW
        else if (dx < -TW / 2) dx += TW
        if (dy > TH / 2) dy -= TH
        else if (dy < -TH / 2) dy += TH
        // 長さ方向に長いくぼみ（長さ方向の距離を縮めて測る）
        const dd = (dx * mmU * 0.42) ** 2 + (dy * mmV) ** 2
        if (dd < d1) {
          d2 = d1
          d1 = dd
          best = k
          bdx = dx * mmU
          bdy = dy * mmV
        } else if (dd < d2) d2 = dd
      }
      const cell = cells[best]
      // セルの境目（稜線）ほど 1、中心ほど 0
      const edge = Math.min(1, Math.max(0, 1 - (Math.sqrt(d2) - Math.sqrt(d1)) / 2.2))
      let nx = -bdx * DIMPLE * 0.42 + cell.tx
      let ny = -bdy * DIMPLE + cell.ty
      let nz = 1
      const l = Math.hypot(nx, ny, nz)
      nx /= l
      ny /= l
      nz /= l
      const o = (y * TW + x) * 4
      dn.data[o] = (nx * 0.5 + 0.5) * 255
      dn.data[o + 1] = (ny * 0.5 + 0.5) * 255
      dn.data[o + 2] = (nz * 0.5 + 0.5) * 255
      dn.data[o + 3] = 255
      const rg = Math.min(1, cell.rough + edge * 0.18) * 255
      dr.data[o] = rg
      dr.data[o + 1] = rg
      dr.data[o + 2] = rg
      dr.data[o + 3] = 255
      // 古美: くぼみの縁（稜線）はわずかに明るく擦れ、くぼみの底は暗い
      const tone = cell.tone * (0.96 + edge * 0.07)
      const cv = Math.min(255, 255 * tone * 0.86)
      dc.data[o] = cv
      dc.data[o + 1] = cv * 0.985
      dc.data[o + 2] = cv * 0.96
      dc.data[o + 3] = 255
    }
  }
  cn.getContext("2d")!.putImageData(dn, 0, 0)
  cr.getContext("2d")!.putImageData(dr, 0, 0)
  cc.getContext("2d")!.putImageData(dc, 0, 0)
  return { cn, cr, cc }
}


// ── 座金（その場で作る。GLB を用意しなくてよい） ──

/** 角を C 面取りした円盤（座金のプレート）。壁の面 z=0 から手前へ厚み t */
function discGeometry(d: number, t: number, chamfer: number): THREE.BufferGeometry {
  const r = d / 2
  const prof = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r, 0),
    new THREE.Vector2(r, t - chamfer),
    new THREE.Vector2(r - chamfer, t),
    new THREE.Vector2(0, t),
  ]
  const g = new THREE.LatheGeometry(prof, 48)
  g.rotateX(Math.PI / 2) // 回転軸 Y → Z（手前向き）
  return g
}

/** ビスの頭（プレートの表に少し出る小さな丸） */
function screwHeads(points: [number, number][], z: number): THREE.BufferGeometry[] {
  return points.map(([x, y]) => {
    const g = new THREE.CylinderGeometry(3.6, 4, 1.6, 16)
    g.rotateX(Math.PI / 2)
    g.translate(x, y, z + 0.8)
    return g
  })
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g
    for (const name of Object.keys(n.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "uv") n.deleteAttribute(name)
    }
    return n
  })
  const m = mergeGeometries(flat)
  if (!m) throw new Error("bracket merge failed")
  for (const g of parts) g.dispose()
  return m
}

/**
 * 丸座金＋L 型グースネック支柱（Clémence の座金A・Élan L）。
 * 座金の中心が原点・壁の面が z=0。支柱は座金の中心から +z へ出て、barZ で上へ曲がり y=rise（バーの下面）へ届く。
 * 手すりに付けるときは、この「上」がバーへ向くように回して置く。
 */
export function roundBracketGeometry(opts: { discD?: number; discT?: number; postD?: number; barZ: number; rise: number }): THREE.BufferGeometry {
  const { discD = 45, discT = 4.5, postD = 13, barZ, rise } = opts
  const pr = postD / 2
  const bend = Math.min(postD, Math.max(rise - 2, 1)) // 曲げの半径（中心線）
  const post: P3[] = []
  const zTurn = barZ - bend
  for (let z = discT - 1; z < zTurn; z += 4) post.push({ x: 0, y: 0, z, r: pr })
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2)
    post.push({ x: 0, y: bend - bend * Math.cos(a), z: zTurn + bend * Math.sin(a), r: pr })
  }
  for (let y = bend + 4; y < rise + 3; y += 4) post.push({ x: 0, y, z: barZ, r: pr })
  post.push({ x: 0, y: rise + 3, z: barZ, r: pr }) // バーに少し食い込ませて隙間を出さない
  const pcd = 14 // ビス穴の配置半径（René と同じく写真読みの値）
  const heads = screwHeads(
    [
      [-pcd * Math.sin(Math.PI / 3), pcd * Math.cos(Math.PI / 3)],
      [pcd * Math.sin(Math.PI / 3), pcd * Math.cos(Math.PI / 3)],
      [0, -pcd],
    ],
    discT
  )
  return merge([discGeometry(discD, discT, 1.2), sweepGeometry(post), ...heads])
}

/**
 * 楕円座金＋まっすぐな支柱（Clémence の座金B＝手すりの上端①）。
 * 座金の中心が原点・壁の面が z=0。支柱は +z へまっすぐ barZ まで（手すりの端がそこに付く）。
 */
export function ovalBracketGeometry(opts: { w?: number; h?: number; t?: number; postD?: number; barZ: number }): THREE.BufferGeometry {
  const { w = 25, h = 60, t = 4.5, postD = 13, barZ } = opts
  const b = 1
  const shape = new THREE.Shape()
  shape.absellipse(0, 0, w / 2 - b, h / 2 - b, 0, Math.PI * 2, false, 0)
  const plate = new THREE.ExtrudeGeometry(shape, { depth: t - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 40 })
  plate.translate(0, 0, b)
  const post = new THREE.CylinderGeometry(postD / 2, postD / 2, barZ - t + 1, 24)
  post.rotateX(Math.PI / 2)
  post.translate(0, 0, t - 1 + (barZ - t + 1) / 2)
  const heads = screwHeads([[0, 17], [0, -17]], t)
  return merge([plate, post, ...heads])
}
