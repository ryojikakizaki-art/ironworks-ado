// Élisabeth の側面図: 手すり本体と両端の唐草エンドを、重なりの順に描く。
// 形の計算は lib/products/elisabeth-end-strand.ts。

export interface RailEndPaths {
  /** 手すりの後ろを通る棒 */
  behind: string[]
  /** 巻きつく区間の手すり（後ろの棒との境に細い線を入れる） */
  overlap: string | null
  /** 手すりから続く本体 */
  main: string
  /** 手すりの手前を通る棒 */
  front: string | null
  /** 手前の棒の両脇の線 */
  frontEdges: string[]
}

export function RailEnds({
  rail,
  railWidth,
  ends,
  color,
  gapColor,
}: {
  rail: string
  railWidth: number
  ends: RailEndPaths[]
  color: string
  /** 棒が重なる所の境の線の色（壁の色） */
  gapColor: string
}) {
  const gap = Math.max(1.2, railWidth * 0.26)
  return (
    <g fill={color} strokeLinejoin="round">
      {ends.map((e, i) => (
        <g key={i}>
          {e.behind.map((d, k) => (
            <path key={k} d={d} />
          ))}
          {e.overlap && <path d={e.overlap} stroke={gapColor} strokeWidth={gap} paintOrder="stroke" />}
        </g>
      ))}
      <path d={rail} fill="none" stroke={color} strokeWidth={railWidth} />
      {ends.map((e, i) => (
        <g key={i}>
          <path d={e.main} />
          {e.frontEdges.map((d, k) => (
            <path key={k} d={d} fill="none" stroke={gapColor} strokeWidth={gap} strokeLinecap="round" />
          ))}
          {e.front && <path d={e.front} />}
        </g>
      ))}
    </g>
  )
}
