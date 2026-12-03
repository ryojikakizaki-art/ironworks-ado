/**
 * 発送通知メールに載せる前に、受注台帳の文字をお客様向けに整える。
 *
 * 台帳の仕様欄・顧客名は工房の控えを兼ねていて、見積から手で記帳した注文には
 * 金額の内訳・業者割・「（藤澤様邸）」のような補足が入っていることがある。
 * 台帳の値は書き換えず、メールに出す文字だけをここで変える。
 */

// 金額（¥5,000 / −¥4,500 / 80,000円）。「50円形」のような形の語は金額とみなさない。
const AMOUNT_SOURCE =
  '[-−–▲△]?\\s*(?:[¥￥]\\s*[\\d０-９][\\d０-９,，.]*|[\\d０-９][\\d０-９,，.]*\\s*万?円(?![形筒柱盤弧板錐周]))';
const hasAmount = (s: string): boolean => new RegExp(AMOUNT_SOURCE).test(s);
const removeAmounts = (s: string): string => s.replace(new RegExp(AMOUNT_SOURCE, 'g'), '');

const DISCOUNT = /割引|値引|業者割|[\d０-９]+\s*[%％]\s*(?:引|OFF|オフ)/i;

// 金額を取ると中身が残らない費用だけの項目（「送料 関東240サイズ ¥7,700」など）。
const COST_ITEM = /^[①-⑳\s]*(?:送料|運搬|交通費|移動|設計費|設計料|施工費|諸経費|取付費)/;

const tidy = (s: string): string =>
  s
    .replace(/[（(][^（）()]*(?:税抜|税込|非課税|消費税)[^（）()]*[）)]/g, '')
    .replace(/[（(]\s*[）)]/g, '')
    .replace(/[ 　]{2,}/g, ' ')
    .trim();

/** 商品名から金額だけを取り除く。金額がなければそのまま返す。 */
export function mailProduct(product: string): string {
  return hasAmount(product) ? tidy(removeAmounts(product)) || product : product;
}

/**
 * 仕様欄から金額・割引・費用だけの項目を取り除く。どれもなければそのまま返す。
 * 取り切れなかったときは空文字（＝メールに仕様の行を出さない）。
 */
export function mailSpec(spec: string): string {
  if (!hasAmount(spec) && !DISCOUNT.test(spec)) return spec;

  const cleaned = spec
    .split(/\s*／\s*|\s+\/\s+/)
    .filter((item) => !DISCOUNT.test(item))
    .filter((item) => !(COST_ITEM.test(item) && hasAmount(item)))
    .map((item) => tidy(removeAmounts(item)))
    .filter(Boolean)
    .join(spec.includes('／') ? '／' : ' / ');

  return /[¥￥]/.test(cleaned) || hasAmount(cleaned) || DISCOUNT.test(cleaned) ? '' : cleaned;
}

/**
 * 宛名から末尾のカッコ書きを外す。
 *   株式会社ラ・カーサ 小林隆茂（藤澤様邸） → 株式会社ラ・カーサ 小林隆茂
 * 会社名のうしろの「（担当者様）」は台帳の標準の書き方なので、担当者名として残す。
 *   株式会社TENアーキテクツ（鎌形様） → 株式会社TENアーキテクツ 鎌形
 * 「〇〇工務店（株）」のような会社の種類は外さない。
 */
export function mailCustomerName(name: string, isCompany: boolean): string {
  const m = name.match(/^(.+?)\s*[（(]([^（）()]+)[）)]\s*$/);
  if (!m) return name;
  const [, base, inside] = m;
  if (/^(?:株|有|同|資|名|医|社|財|一社|一財|福|学|宗)$/.test(inside.trim())) return name;

  const contact = inside.match(/^\s*([^・、,／/]+?)\s*様\s*$/)?.[1];
  const isContact = contact && !/邸|宅|現場|様|請求|納品|受取/.test(contact);
  return isCompany && isContact ? `${base} ${contact}` : base;
}
