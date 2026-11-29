"use client"

// Élisabeth（直階段）の 3D 表示。参考価格シミュレーターに入れた段数・幅・高さ・エンドどおりの
// 階段と壁に、波の曲線の手すり（22φ 鎚目）・唐草エンド・丸座金を付けた姿を見せる。
// elisabeth-3d-button.tsx から next/dynamic で読み込むので、three.js は押したときだけ落ちてくる。
//
// 形の出どころ（2D 図と同じものを使う＝形が食い違わない）:
//   - 手すりの曲線   … lib/products/elisabeth-rail-geometry.ts（側面図と共通の計算）
//   - 唐草エンド     … lib/products/elisabeth-end-3d.ts（側面図のトレースから起こした中心線＋太さ）
//   - 座金＋支柱     … René と同じ丸座金の GLB（public/models/rene-bracket.glb）
// 2D 図は唐草を見やすさのため 1.6 倍に誇張しているが、立体は実寸（22φ の切り口に合う大きさ）。
//
// 座標（mm・Y が上）: 壁の面が z=0、階段は手前（+z）。x=0 が 1段目の段鼻、y=0 が床。

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { buildElisabethRail } from "@/lib/products/elisabeth-rail-geometry"
import { END_3D } from "@/lib/products/elisabeth-end-3d"
import { loadBracketGeometry } from "./rail-3d-viewer"

const BAR_R = 11 // 22φ
const WALL_GAP_MM = 40 // 壁〜手すり背面
const BAR_Z = WALL_GAP_MM + BAR_R
const ARM_BELOW_BAR_MM = 20 // 手すり下面〜支柱の水平部（René の座金 GLB と同じ）
const BRACKET_GLB = "/models/rene-bracket.glb"
const STAIR_DEPTH = 780 // 階段の幅（壁から手前へ）
const TREAD_T = 30 // 踏み板の厚み
const TILT_RAMP_MM = 60 // エンドの下げ角を付け根からこの長さでなじませる（折れ目を出さない）
const WRAP_MM = 70 // Type B: 戻りのストランドが手すりの手前へ回り込む区間
const RADIAL = 18 // 断面の分割数
const HAMMER_TILE_MM = 140 // 鎚目テクスチャ 1 枚ぶんの長さ（周方向は 1 周）

export interface Elisabeth3DViewerProps {
  N: number // 段数（最後＝昇りきった2階）
  W: number // 1段目〜最上段の段鼻の水平距離
  H: number // 床〜最上段
  kick: number // 蹴込（段鼻の出）
  RB: number // 下側エンド部（段鼻〜唐草の先端）
  RT: number // 上側エンド部
  L: number
  zakinCount: number
  endBottom: string
  endTop: string
  /** 2D 図と同じ、唐草の先端を下げる角度（度。負＝上げる） */
  tiltBottomDeg: number
  tiltTopDeg: number
}

type P3 = { x: number; y: number; z: number; r: number }

/** 唐草の点列（外向き x・上向き y・半径）に、先端を下げる角度を付け根からなじませて掛ける */
function endPoints(id: string, tiltDeg: number): { x: number; y: number; r: number }[] {
  const flat = END_3D[id] ?? END_3D.A
  const out: { x: number; y: number; r: number }[] = []
  let s = 0
  for (let i = 0; i < flat.length; i += 3) {
    const x = flat[i]
    const y = flat[i + 1]
    if (i > 0) s += Math.hypot(x - flat[i - 3], y - flat[i - 2])
    const t = Math.min(s / TILT_RAMP_MM, 1)
    const a = (-tiltDeg * Math.PI) / 180 * (t * t * (3 - 2 * t))
    out.push({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a), r: flat[i + 2] })
  }
  return out
}

/** 唐草の水平の張り出し（付け根〜いちばん外の端） */
function endReach(pts: { x: number; r: number }[]): number {
  return Math.max(...pts.map((p) => p.x + p.r))
}

/** Type B の戻りのストランドは実物では手すりに巻き付く → 終わりの区間を手すりの手前へ逃がす */
function wrapFront(pts: P3[], fromEnd: boolean) {
  let s = 0
  const n = pts.length
  for (let k = 1; k < n; k++) {
    const i = fromEnd ? n - 1 - k : k
    const j = fromEnd ? i + 1 : i - 1
    s += Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)
    if (s > WRAP_MM) break
    const t = 1 - s / WRAP_MM
    pts[i].z += (BAR_R + pts[i].r + 0.5) * (t * t * (3 - 2 * t))
  }
  const tip = fromEnd ? pts[n - 1] : pts[0]
  tip.z += BAR_R + tip.r + 0.5
}

/** 中心線＋半径の点列を、太さの変わる丸棒にする（u＝長さ方向 mm、v＝周方向） */
function sweepGeometry(path: P3[]): THREE.BufferGeometry {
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

function makeHammerMaps(): { normal: THREE.CanvasTexture; rough: THREE.CanvasTexture; color: THREE.CanvasTexture } {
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

export default function Elisabeth3DViewer(props: Elisabeth3DViewerProps) {
  const { N, W, H, kick, RB, RT, L, zakinCount, endBottom, endTop, tiltBottomDeg, tiltTopDeg } = props
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false
    let raf = 0

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch {
      setStatus("error")
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.9
    renderer.domElement.style.display = "block"
    renderer.domElement.style.touchAction = "none"
    host.appendChild(renderer.domElement)

    const disposables: { dispose: () => void }[] = []
    const keep = <T extends { dispose: () => void }>(o: T) => {
      disposables.push(o)
      return o
    }

    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#f3f4f6")
    const pmrem = keep(new THREE.PMREMGenerator(renderer))
    const envTex = keep(pmrem.fromScene(new RoomEnvironment(), 0.04).texture)
    scene.environment = envTex
    scene.environmentIntensity = 0.35

    // ── 手すりの形（2D 図と同じ計算・唐草だけ実寸） ──
    const riser = H / N
    const going = W / (N - 1)
    const eb = endPoints(endBottom, tiltBottomDeg)
    const et = endPoints(endTop, tiltTopDeg)
    const geo = buildElisabethRail({
      W, H, riser, RB, RT, L, zakinCount,
      reachBottom: endReach(eb),
      reachTop: endReach(et),
    })
    // レールの中心線を 10mm 間隔に（25mm 間隔の折れ線のままだと曲がりが角張る）
    const railCurve = new THREE.CatmullRomCurve3(
      geo.pts.map((p) => new THREE.Vector3(p.x, p.y, BAR_Z)),
      false,
      "centripetal"
    )
    const railLen = railCurve.getLength()
    const railPts = railCurve.getSpacedPoints(Math.max(8, Math.round(railLen / 10)))
    const first = railPts[0]
    const last = railPts[railPts.length - 1]
    const bottom: P3[] = eb.map((p) => ({ x: first.x - p.x, y: first.y + p.y, z: BAR_Z, r: p.r })).reverse()
    const top: P3[] = et.map((p) => ({ x: last.x + p.x, y: last.y + p.y, z: BAR_Z, r: p.r }))
    if (endBottom === "B") wrapFront(bottom, false)
    if (endTop === "B") wrapFront(top, true)
    const path: P3[] = [
      ...bottom.slice(0, -1),
      ...railPts.map((p) => ({ x: p.x, y: p.y, z: p.z, r: BAR_R })),
      ...top.slice(1),
    ]

    // 全体の範囲（階段＋手すり）
    const xMin = Math.min(geo.x0, ...path.map((p) => p.x)) - 150
    const xMax = Math.max(geo.x3, ...path.map((p) => p.x)) + 150
    const yMax = Math.max(...path.map((p) => p.y)) + 60

    // ── 壁・床・階段 ──
    const wallMat = keep(new THREE.MeshStandardMaterial({ color: "#d6d7d6", roughness: 0.95, metalness: 0 }))
    const wall = new THREE.Mesh(keep(new THREE.PlaneGeometry(20000, 14000)), wallMat)
    wall.position.set((xMin + xMax) / 2, 5000, 0)
    wall.receiveShadow = true
    scene.add(wall)

    const woodMat = keep(new THREE.MeshStandardMaterial({ color: "#b9895c", roughness: 0.6, metalness: 0 }))
    const floorMat = keep(new THREE.MeshStandardMaterial({ color: "#9c7149", roughness: 0.65, metalness: 0 }))
    const riserMat = keep(new THREE.MeshStandardMaterial({ color: "#f2f2f1", roughness: 0.9, metalness: 0 }))
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(30000, 30000)), floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set((xMin + xMax) / 2, 0, 15000)
    floor.receiveShadow = true
    scene.add(floor)

    const box = (x0: number, x1: number, y0: number, y1: number, mat: THREE.Material) => {
      const g = keep(new THREE.BoxGeometry(x1 - x0, y1 - y0, STAIR_DEPTH))
      const m = new THREE.Mesh(g, mat)
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, STAIR_DEPTH / 2)
      m.castShadow = true
      m.receiveShadow = true
      scene.add(m)
    }
    const upperEnd = xMax + 1200
    // 段の側面（手前の面）の輪郭線。側面は壁と同じ向きで同じ明るさになり、線がないと階段が壁に溶ける
    const outline: number[] = []
    const seg = (ax: number, ay: number, bx: number, by: number) => outline.push(ax, ay, STAIR_DEPTH + 0.5, bx, by, STAIR_DEPTH + 0.5)
    for (let k = 1; k <= N; k++) {
      const nose = (k - 1) * going
      const treadTop = k * riser
      const back = k === N ? upperEnd : k * going + kick
      // 段の本体（蹴込み板・側面）と、段鼻が蹴込みぶん出た踏み板
      box(nose + kick, back, 0, treadTop - TREAD_T, riserMat)
      box(nose, back, treadTop - TREAD_T, treadTop, k === N ? floorMat : woodMat)
      const prevTop = (k - 1) * riser
      seg(nose + kick, prevTop, nose + kick, treadTop - TREAD_T) // 蹴込み
      seg(nose, treadTop - TREAD_T, nose, treadTop) // 段鼻
      seg(nose, treadTop, k === N ? upperEnd : nose + going, treadTop) // 踏み面
      seg(nose, treadTop - TREAD_T, nose + kick, treadTop - TREAD_T)
    }
    const outlineGeom = keep(new THREE.BufferGeometry())
    outlineGeom.setAttribute("position", new THREE.Float32BufferAttribute(outline, 3))
    const outlineMat = keep(new THREE.LineBasicMaterial({ color: "#a9adb3" }))
    scene.add(new THREE.LineSegments(outlineGeom, outlineMat))

    // 照明
    scene.add(new THREE.HemisphereLight("#ffffff", "#cfccc7", 0.55))
    const sun = new THREE.DirectionalLight("#ffffff", 1.6)
    const cx = (xMin + xMax) / 2
    sun.position.set(cx - 900, yMax + 1400, 1900)
    sun.target.position.set(cx, yMax * 0.5, 0)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    const span = Math.max(xMax - xMin, yMax) * 0.75 + 400
    sc.left = -span
    sc.right = span
    sc.top = span
    sc.bottom = -span
    sc.near = 100
    sc.far = 9000
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 1.2
    scene.add(sun)
    scene.add(sun.target)

    // ── 手すり（鎚目・古美の黒） ──
    const maps = makeHammerMaps()
    keep(maps.normal)
    keep(maps.rough)
    keep(maps.color)
    const ironMat = keep(
      new THREE.MeshStandardMaterial({
        color: "#4a4844",
        map: maps.color,
        normalMap: maps.normal,
        normalScale: new THREE.Vector2(1, 1),
        roughness: 1,
        roughnessMap: maps.rough,
        metalness: 0.35,
        envMapIntensity: 1.4,
      })
    )
    const railGeom = keep(sweepGeometry(path))
    const rail = new THREE.Mesh(railGeom, ironMat)
    rail.castShadow = true
    rail.receiveShadow = true
    scene.add(rail)

    // ── カメラ（斜め手前・少し上から、階段と手すり全体が入る位置） ──
    const camera = new THREE.PerspectiveCamera(35, 1, 10, 60000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.zoomToCursor = true
    controls.minAzimuthAngle = -1.3
    controls.maxAzimuthAngle = 1.3
    controls.minPolarAngle = 0.2
    controls.maxPolarAngle = Math.PI / 2 - 0.02 // 床の下には回り込まない

    // 横長の画面＝斜め手前から階段ごと（2D の側面図に近い見え方で波の形が分かる）。
    // 縦長の画面（スマホ）＝1段目の手前から階段を見上げる（実際に階段を上る人の目線・写真 01 と同じ向き）。
    // 縦長で横から全体を入れると手すりが小さくなりすぎるため
    const railBox = new THREE.Box3()
    for (const p of path) railBox.expandByPoint(new THREE.Vector3(p.x, p.y, 0))
    railBox.max.z = BAR_Z + 15
    const fitCamera = () => {
      const portrait = camera.aspect < 0.9
      const bb = portrait
        ? railBox.clone()
        : new THREE.Box3(new THREE.Vector3(xMin, 0, 0), new THREE.Vector3(xMax, yMax, STAIR_DEPTH * 0.6))
      const center = bb.getCenter(new THREE.Vector3())
      if (portrait) center.z = 300
      const dir = (portrait ? new THREE.Vector3(-0.75, 0.12, 0.65) : new THREE.Vector3(0.22, 0.18, 1)).normalize()
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
        (i) => new THREE.Vector3(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z)
      )
      let dist = bb.getSize(new THREE.Vector3()).length()
      for (let k = 0; k < 50; k++) {
        camera.position.copy(center).addScaledVector(dir, dist)
        camera.lookAt(center)
        camera.updateMatrixWorld()
        const m = Math.max(...corners.map((c) => { const p = c.clone().project(camera); return Math.max(Math.abs(p.x), Math.abs(p.y)) }))
        if (m > 0.94) dist *= 1.05
        else if (m < 0.84) dist *= 0.96
        else break
      }
      controls.target.copy(center)
      controls.minDistance = 150
      controls.maxDistance = dist * 2.2
      controls.update()
    }

    const resize = () => {
      const w = host.clientWidth
      const h = host.clientHeight
      if (w === 0 || h === 0) return
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    // お客様が触る前に窓の大きさが変わったら（スマホの縦横回転など）見る位置も合わせ直す
    let touched = false
    controls.addEventListener("start", () => {
      touched = true
    })
    resize()
    fitCamera()
    const ro = new ResizeObserver(() => {
      resize()
      if (!touched) fitCamera()
    })
    ro.observe(host)

    const tick = () => {
      controls.update()
      renderer.render(scene, camera)
      raf = requestAnimationFrame(tick)
    }
    tick()

    // ── 座金＋支柱（René と同じ丸座金）。手すりに直角に付く（2D 図と同じ向き） ──
    let bracketGeom: THREE.BufferGeometry | null = null
    loadBracketGeometry(BRACKET_GLB)
      .then((g) => {
        if (disposed) {
          g.dispose()
          return
        }
        bracketGeom = g
        const plain = keep(new THREE.MeshStandardMaterial({ color: "#2c2b29", roughness: 0.5, metalness: 0.4 }))
        const drop = BAR_R + ARM_BELOW_BAR_MM
        for (const z of geo.zakin) {
          // 曲げた手すりの上でいちばん近い点に付け、その点の傾きに直角に立てる
          let bi = 0
          let bd = Infinity
          for (let i = 0; i < railPts.length; i++) {
            const d = (railPts[i].x - z.x) ** 2 + (railPts[i].y - z.y) ** 2
            if (d < bd) {
              bd = d
              bi = i
            }
          }
          const a = railPts[Math.max(bi - 1, 0)]
          const b = railPts[Math.min(bi + 1, railPts.length - 1)]
          const ang = Math.atan2(b.y - a.y, b.x - a.x)
          const p = railPts[bi]
          const m = new THREE.Mesh(g, plain)
          m.rotation.z = ang
          m.position.set(p.x + Math.sin(ang) * drop, p.y - Math.cos(ang) * drop, 0)
          m.castShadow = true
          m.receiveShadow = true
          scene.add(m)
        }
        setStatus("ready")
      })
      .catch(() => {
        if (!disposed) setStatus("error")
      })

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      bracketGeom?.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      // 開け閉めを繰り返してもブラウザの WebGL 上限に達しないよう、すぐ手放す
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [N, W, H, kick, RB, RT, L, zakinCount, endBottom, endTop, tiltBottomDeg, tiltTopDeg])

  return (
    <div className="relative h-full w-full">
      <div ref={hostRef} className="absolute inset-0" />
      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-muted-foreground">
          読み込み中…
        </div>
      )}
      {status === "error" && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#f3f4f6] p-6 text-center text-[13px] leading-relaxed text-muted-foreground">
          お使いの端末では立体表示ができませんでした。
          <br />
          上の側面図でご確認ください。
        </div>
      )}
    </div>
  )
}
