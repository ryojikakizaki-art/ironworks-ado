// 商品ページの「この長さを立体で見る（3D）」に使う、商品ごとの形の設定。
// ここに載っている商品だけにボタンが出る（2026-11-26 René から開始・同日 6 商品を追加）。
//
// 部品の分担:
//   - 座金＋支柱 … SolidCraft で作図した GLB（public/models/*.glb）。原本は _drafts/3d/*.solidcraft（git 対象外）
//   - バー本体   … 長さが毎回変わるので rail-3d-viewer.tsx がその場で作る
// 寸法の出どころ:
//   - 横型 … rene-svg.ts の座金側面詳細図（丸パイプは壁〜パイプ背面 40mm、FB は壁〜FB 中心 40mm。
//            支柱の水平部はバー下面から 20mm 下・R9 で上へ曲げる）。座金は丸 φ45・表の角テーパー C1.5・段付き穴3つ
//   - 縦型 … vertical-cad-svg.ts の側面図（壁〜バー背面 40mm・支柱はまっすぐ）。座金A 55×35／B 60×25 の楕円を
//            横長に付け、段付き穴2つ（40mm 間隔）。支柱径は商品の washerPostDiameter（既定 9φ）
//
// 3D にしていない商品と理由（2026-11-26）:
//   （Émile・Gaston・鎚目 TSUCHIME は「鎚目の質感は CG だと安っぽく見える」として見送っていたが、
//     2026-11-29 蠣﨑さん指示で追加。Élisabeth・Clémence と同じ鎚目テクスチャ（forged-bar-3d.ts）で表現する。
//     Gaston は両端のループと三角の座金もその場で作る）
//   - Scroll・Fabrice・European … 渦巻きなど鍛造の形で、長さも固定のため

import { getWasherPostDiameter, type DrawingProductConfig, type WasherTypeId } from "./products"

export type Rail3DProfile =
  | { type: "round"; diameter: number }
  | { type: "flat"; width: number; thickness: number } // width＝壁から手前へ向かう幅（寝かせて付ける）

export type Rail3DColor = "black" | "white" | "antique" // antique＝銀古美（Émile）

export interface Rail3DSpec {
  orientation: "horizontal" | "vertical"
  profile: Rail3DProfile
  color: Rail3DColor
  bracketGlb: string
  /** 鎚目仕上げ（バーに叩いたくぼみのテクスチャを貼る） */
  hammered?: boolean
  /** 鎚目の細かさ（1＝Émile と同じ。大きいほどくぼみが小さく多い） */
  hammerScale?: number
  /** 端の形（gaston-loop＝Gaston の両端の涙形ループ）。なし＝まっすぐな端 */
  ends?: "gaston-loop"
  /** 座金を GLB でなくその場で作る（gaston＝三角の叩き板＋J 字の腕＋鋲） */
  procBracket?: "gaston"
  /** 座金を支柱まわりに回す角度（rad）。縦型の楕円座金は横長が標準、TSUCHIME は縦長（π/2） */
  bracketRotZ?: number
}

interface ModelDef {
  orientation: "horizontal" | "vertical"
  profile: Rail3DProfile
  color: Rail3DColor
  hammered?: boolean
  hammerScale?: number
  ends?: "gaston-loop"
  procBracket?: "gaston"
  bracketRotZ?: number
  // 横型は商品ごとに 1 種類。縦型は座金タイプ×支柱径で決まるので null。procBracket の商品は使わない
  bracketGlb: string | null
}

const ROUND_25: Rail3DProfile = { type: "round", diameter: 25.4 }

const MODELS: Record<string, ModelDef> = {
  rene: { orientation: "horizontal", profile: ROUND_25, color: "black", bracketGlb: "/models/rene-bracket.glb" },
  claire: { orientation: "horizontal", profile: ROUND_25, color: "white", bracketGlb: "/models/rene-bracket.glb" },
  marcel: {
    orientation: "horizontal",
    profile: { type: "flat", width: 32, thickness: 9 },
    color: "black",
    bracketGlb: "/models/marcel-bracket.glb",
  },
  // Émile＝Marcel と同じ FB 9×32 を寝かせる・座金も同じ丸φ45＋J字。仕上げだけ鎚目・銀古美（2026-11-29）
  emile: {
    orientation: "horizontal",
    profile: { type: "flat", width: 32, thickness: 9 },
    color: "antique",
    hammered: true,
    bracketGlb: "/models/marcel-bracket.glb",
  },
  // Gaston＝極太 32φ 鎚目・銀古美。両端は涙形のループ、座金は三角の叩き板＋J 字の腕＋鋲（2026-11-29・商品写真から）
  gaston: {
    orientation: "horizontal",
    profile: { type: "round", diameter: 32 },
    color: "antique",
    hammered: true,
    ends: "gaston-loop",
    procBracket: "gaston",
    bracketGlb: null,
  },
  claude: { orientation: "vertical", profile: ROUND_25, color: "black", bracketGlb: null },
  catherine: { orientation: "vertical", profile: ROUND_25, color: "white", bracketGlb: null },
  antoine: { orientation: "vertical", profile: ROUND_25, color: "black", bracketGlb: null },
  alexandre: { orientation: "vertical", profile: { type: "round", diameter: 31.8 }, color: "black", bracketGlb: null },
  // 鎚目 TSUCHIME＝FB 32×12 を 32mm の面を正面に縦に付ける（壁〜背面 40mm）。座金B（25×60）を縦長に・支柱 13φ。
  // 仕様図（stores/fd89bcb0…）どおり。鎚目は正面の面に貼る（2026-11-29）
  tsuchime: {
    orientation: "vertical",
    profile: { type: "flat", width: 12, thickness: 32 },
    color: "black",
    hammered: true,
    hammerScale: 2.4, // 写真 2 の細かい鎚目（32mm の面にくぼみ 6 つほど）
    bracketGlb: null,
    bracketRotZ: Math.PI / 2,
  },
}

/** 縦型の座金＋支柱の GLB（作ってあるのは座金A/B × 支柱 9φ/13φ の 4 種類） */
function verticalBracketGlb(washerType: WasherTypeId, postDiameter: number): string | null {
  if (postDiameter !== 9 && postDiameter !== 13) return null
  return `/models/washer-${washerType === "B" ? "b" : "a"}-${postDiameter}.glb`
}

/**
 * 3D 表示の設定。3D にしていない商品は null（ボタンを出さない）。
 * color は白仕上げを選べる商品（Alexandre）でお客様が選んだ色。
 */
export function getRail3DSpec(
  product: DrawingProductConfig,
  opts: { washerType: WasherTypeId; color?: Rail3DColor }
): Rail3DSpec | null {
  const def = MODELS[product.slug]
  if (!def) return null
  const washerType = product.washerSpec ? opts.washerType : "A"
  const bracketGlb = def.procBracket
    ? ""
    : def.bracketGlb ?? verticalBracketGlb(washerType, getWasherPostDiameter(product, washerType))
  if (bracketGlb === null || (!bracketGlb && !def.procBracket)) return null
  return {
    orientation: def.orientation,
    profile: def.profile,
    color: product.colorOptions && opts.color ? opts.color : def.color,
    bracketGlb,
    hammered: def.hammered,
    hammerScale: def.hammerScale,
    ends: def.ends,
    procBracket: def.procBracket,
    bracketRotZ: def.bracketRotZ,
  }
}
