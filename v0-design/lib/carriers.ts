/**
 * 配送業者ごとの表示名と追跡URL生成。
 *
 * - sagawa    … 佐川急便。追跡番号を必須にし、メールに追跡ページへのリンクを載せる。
 * - clickpost … クリックポスト（日本郵便）。レンジフードフックなど小物の発送用。
 *               追跡番号は入れず、メールは「発送しました」だけのご案内にする。
 * ヤマト等を追加するときは、このマップに 1 エントリ足す。
 */

export type CarrierCode = 'sagawa' | 'clickpost';

type Carrier = {
  readonly name: string;
  /** 追跡番号を使うか。false なら番号なしで発送通知を送る。 */
  readonly tracked: boolean;
  readonly trackingUrl?: (trackingNumber: string) => string;
};

export const CARRIERS: Record<CarrierCode, Carrier> = {
  sagawa: {
    name: '佐川急便',
    tracked: true,
    // 追跡番号はハイフンを除いた数字のみで投げる（佐川の追跡フォームの仕様）。
    // エンドポイントは okurijosearch.do（okurijoinput.do は 404）。
    trackingUrl: (no) =>
      `https://k2k.sagawa-exp.co.jp/p/web/okurijosearch.do?okurijoNo=${no.replace(/\D/g, '')}`,
  },
  clickpost: {
    name: 'クリックポスト（日本郵便）',
    tracked: false,
  },
};

export const DEFAULT_CARRIER: CarrierCode = 'sagawa';

export function isCarrierCode(v: unknown): v is CarrierCode {
  return typeof v === 'string' && v in CARRIERS;
}

/**
 * 受注台帳の商品欄から、クリックポストで送る注文かを判定する。
 * カート注文は「 ／ 」区切りで並ぶので、全部がレンジフードフックのときだけ true
 * （手すりと一緒なら佐川でまとめて送るため false）。
 */
export function isClickPostOrder(product: string): boolean {
  const parts = String(product ?? '')
    .split('／')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 && parts.every((p) => p.includes('レンジフードフック'));
}
