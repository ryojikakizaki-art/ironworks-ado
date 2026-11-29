"use client"

// 曲げのある壁付け手すり（Clémence・Élan L）の 3D 表示。curved-rail-3d-button.tsx から next/dynamic で
// 読み込むので、three.js は「立体で見る」を押したときだけ落ちてくる（2026-11-29 蠣﨑さん指示）。
//
// 形の出どころ:
//   - Clémence … lib/drawing-modal/clemence-svg.ts（ミニ図解・設計図と同じ形状関数）。22φ 鎚目。
//                座金B（①・楕円 25×60＋まっすぐな支柱）、座金A（②③・丸 φ45＋13φ の L 型グースネック）
//   - Élan L   … 商品画像（縦 1000 × 横 1300 の一律サイズ）どおりの L 字。31.8φ・艶消し黒。
//                曲げの半径・座金の位置は商品画像からの読み取り（ELAN_* の定数）。2026-11-29 蠣﨑さん確認済み
// 棒は forged-bar-3d.ts の sweepGeometry（Élisabeth と同じ）。座標は mm・Y が上・壁の面が z=0。

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { clemencePathY, clemenceShape, ROUND_DISC_OFFSET_MM } from "@/lib/drawing-modal/clemence-svg"
import { makeHammerMaps, ovalBracketGeometry, roundBracketGeometry, sweepGeometry, type P3 } from "./forged-bar-3d"

const WALL_GAP_MM = 40 // 壁〜手すり背面

// Élan L（一律サイズ・商品画像から読み取り・2026-11-29 蠣﨑さんが R60・座金位置とも確認）
const ELAN_D = 31.8
const ELAN_V = 1000 // 縦（外寸）
const ELAN_H = 1300 // 横（外寸）
const ELAN_BEND_R = 60 // 角の曲げ半径（中心線）
const ELAN_ARM_MM = 20 // バーの面〜座金の中心（René と同じ）
const ELAN_BRACKET_FROM_TOP = 150 // 縦の座金：上端から
const ELAN_BRACKETS_X = [180, 1120] // 横の座金：縦の棒の中心から

export type CurvedRailModel =
  | { kind: "clemence"; W: number; H: number; X2: number; X3: number; EXT: number }
  | { kind: "elan-l" }

export interface CurvedRail3DViewerProps {
  model: CurvedRailModel
}

interface Placed {
  geom: THREE.BufferGeometry
  x: number
  y: number
  rotZ: number
}

interface Built {
  path: P3[]
  hammered: boolean
  brackets: Placed[]
}

function buildClemence(m: Extract<CurvedRailModel, { kind: "clemence" }>): Built {
  const r = 11
  const barZ = WALL_GAP_MM + r
  const C = r
  const { xm, curlStart, totalW, y0 } = clemenceShape(m.W, m.H, m.EXT)
  const path: P3[] = []
  const bez = (t: number, a: number, b: number, c: number, d: number) =>
    (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
  // ① から S 字で下りて水平へ（clemencePathD と同じ制御点）
  for (let i = 0; i <= 60; i++) {
    const t = i / 60
    path.push({ x: bez(t, 0, 0.45 * xm, 0.55 * xm, xm), y: bez(t, y0, y0, C, C), z: barZ, r })
  }
  for (let x = xm + 20; x < curlStart; x += 20) path.push({ x, y: C, z: barZ, r })
  // 末端は下向きに曲げ下げる（Q 曲線・水平線から 25mm 下）
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    const x = (1 - t) ** 2 * curlStart + 2 * (1 - t) * t * (totalW - 8) + t * t * totalW
    const y = (1 - t) ** 2 * C + 2 * (1 - t) * t * C + t * t * (C - 25)
    if (i === 0 && path.length && Math.abs(path[path.length - 1].x - x) < 0.5) continue
    path.push({ x, y, z: barZ, r })
  }
  const round = roundBracketGeometry({ barZ, rise: ROUND_DISC_OFFSET_MM - r })
  const oval = ovalBracketGeometry({ barZ })
  const brackets: Placed[] = [{ geom: oval, x: 0, y: y0, rotZ: 0 }]
  for (const bx of [m.X2, m.X3]) {
    brackets.push({ geom: round, x: bx, y: clemencePathY(m.W, m.H, bx, m.EXT) - ROUND_DISC_OFFSET_MM, rotZ: 0 })
  }
  return { path, hammered: true, brackets }
}

function buildElanL(): Built {
  const r = ELAN_D / 2
  const barZ = WALL_GAP_MM + r
  const R = ELAN_BEND_R
  const top = ELAN_V - 2 * r // 縦の棒の上端（中心線。先端の丸みを足すと外寸 1000）
  const right = ELAN_H - 2 * r
  const path: P3[] = []
  for (let y = top; y > R; y -= 20) path.push({ x: 0, y, z: barZ, r })
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI + (i / 16) * (Math.PI / 2) // 左 → 下
    path.push({ x: R + R * Math.cos(a), y: R + R * Math.sin(a), z: barZ, r })
  }
  for (let x = R + 20; x < right; x += 20) path.push({ x, y: 0, z: barZ, r })
  path.push({ x: right, y: 0, z: barZ, r })
  const g = roundBracketGeometry({ barZ, rise: ELAN_ARM_MM })
  const off = r + ELAN_ARM_MM
  const brackets: Placed[] = [
    // 縦の棒：座金は内側（右）。支柱の「上」が −x（バー）を向くよう 90° 回す
    { geom: g, x: off, y: top + r - ELAN_BRACKET_FROM_TOP, rotZ: Math.PI / 2 },
    ...ELAN_BRACKETS_X.map((x) => ({ geom: g, x, y: -off, rotZ: 0 })),
  ]
  return { path, hammered: false, brackets }
}

export default function CurvedRail3DViewer({ model }: CurvedRail3DViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<"ready" | "error">("ready")
  const key = JSON.stringify(model)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const m = JSON.parse(key) as CurvedRailModel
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

    const built = m.kind === "clemence" ? buildClemence(m) : buildElanL()
    for (const b of built.brackets) if (!disposables.includes(b.geom)) keep(b.geom)

    // 範囲（手すり＋座金）
    const box = new THREE.Box3()
    for (const p of built.path) box.expandByPoint(new THREE.Vector3(p.x, p.y, p.z))
    for (const b of built.brackets) box.expandByPoint(new THREE.Vector3(b.x, b.y, 0))
    box.expandByScalar(40)
    const size = box.getSize(new THREE.Vector3())
    const mid = box.getCenter(new THREE.Vector3())

    // 壁
    const wall = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(size.x + 12000, size.y + 8000)),
      keep(new THREE.MeshStandardMaterial({ color: "#d6d7d6", roughness: 0.95, metalness: 0 }))
    )
    wall.position.set(mid.x, mid.y, 0)
    wall.receiveShadow = true
    scene.add(wall)

    // 照明
    scene.add(new THREE.HemisphereLight("#ffffff", "#cfccc7", 0.55))
    const sun = new THREE.DirectionalLight("#ffffff", 1.6)
    sun.position.set(mid.x - size.x * 0.3 - 300, mid.y + 900 + size.y * 0.4, 1100)
    sun.target.position.set(mid.x, mid.y, 0)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const span = Math.max(size.x, size.y) * 0.7 + 300
    const sc = sun.shadow.camera
    sc.left = -span
    sc.right = span
    sc.top = span
    sc.bottom = -span
    sc.near = 10
    sc.far = 6000
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.8
    scene.add(sun)
    scene.add(sun.target)

    // 手すり（Clémence＝鎚目の黒・Élan L＝艶消し黒）
    let barMat: THREE.MeshStandardMaterial
    if (built.hammered) {
      const maps = makeHammerMaps()
      keep(maps.normal)
      keep(maps.rough)
      keep(maps.color)
      barMat = keep(
        new THREE.MeshStandardMaterial({
          color: "#4a4844",
          map: maps.color,
          normalMap: maps.normal,
          roughness: 1,
          roughnessMap: maps.rough,
          metalness: 0.35,
          envMapIntensity: 1.4,
        })
      )
    } else {
      barMat = keep(new THREE.MeshStandardMaterial({ color: "#232323", roughness: 0.55, metalness: 0.1, envMapIntensity: 1.2 }))
    }
    const rail = new THREE.Mesh(keep(sweepGeometry(built.path)), barMat)
    rail.castShadow = true
    rail.receiveShadow = true
    scene.add(rail)

    const plain = keep(new THREE.MeshStandardMaterial({ color: "#2c2b29", roughness: 0.5, metalness: 0.4 }))
    for (const b of built.brackets) {
      const mesh = new THREE.Mesh(b.geom, plain)
      mesh.position.set(b.x, b.y, 0)
      mesh.rotation.z = b.rotZ
      mesh.castShadow = true
      mesh.receiveShadow = true
      scene.add(mesh)
    }

    // カメラ（斜め右上の手前から・全体が入る距離）
    const camera = new THREE.PerspectiveCamera(35, 1, 5, 40000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.zoomToCursor = true
    controls.minAzimuthAngle = -1.35
    controls.maxAzimuthAngle = 1.35
    controls.minPolarAngle = 0.25
    controls.maxPolarAngle = Math.PI - 0.25

    const fitCamera = () => {
      const center = mid.clone().setZ(30)
      const dir = new THREE.Vector3(0.38, 0.22, 1).normalize()
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
        (i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
      )
      let dist = size.length()
      for (let k = 0; k < 50; k++) {
        camera.position.copy(center).addScaledVector(dir, dist)
        camera.lookAt(center)
        camera.updateMatrixWorld()
        const mx = Math.max(...corners.map((c) => { const p = c.clone().project(camera); return Math.max(Math.abs(p.x), Math.abs(p.y)) }))
        if (mx > 0.9) dist *= 1.05
        else if (mx < 0.78) dist *= 0.96
        else break
      }
      controls.target.copy(center)
      controls.minDistance = 100
      controls.maxDistance = dist * 2.5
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

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      // 開け閉めを繰り返してもブラウザの WebGL 上限に達しないよう、すぐ手放す
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [key])

  return (
    <div className="relative h-full w-full">
      <div ref={hostRef} className="absolute inset-0" />
      {status === "error" && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#f3f4f6] p-6 text-center text-[13px] leading-relaxed text-muted-foreground">
          お使いの端末では立体表示ができませんでした。
          <br />
          商品写真・図でご確認ください。
        </div>
      )}
    </div>
  )
}
