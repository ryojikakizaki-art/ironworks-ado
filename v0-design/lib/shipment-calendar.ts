/**
 * 発送を記録したときに、その注文の Google カレンダーの予定を実際の日付へ合わせる。
 *
 * 予定（制作開始 / 制作完了予定 / 発送予定 / 到着予定）は入金・決済の時点で営業日計算した目安なので、
 * 早く発送すると「もう終わった注文の発送予定」が先の日付に残る（2026-12-03 牧様・TENアーキテクツ様）。
 *
 *   - 制作開始・制作完了予定・発送予定・発送TODO … 発送日より先にあるものだけ、発送日へ移す
 *   - 到着予定 … 発送日の翌日へ移す。お届け希望日の指定がある注文は動かさない
 *
 * 対象は説明欄に「注文番号: X」または「Stripe Session: X」の行がある終日予定だけ。
 * 手で作った予定（現地採寸など）には触れない。
 */

export type CalendarEventLite = {
  id?: string | null;
  summary?: string | null;
  description?: string | null;
  start?: { date?: string | null } | null;
};

export type ShipmentMove = { id: string; date: string };

const WORK_EVENT = /^(?:【[^】]*】)?\s*(?:制作開始|制作完了予定|発送予定|発送TODO)/;
const ARRIVAL_EVENT = /^(?:【[^】]*】)?\s*到着予定/;
// 「お届け希望 日付指定なし 午前中」は日付の指定ではない。
const HAS_ARRIVAL_DATE = /(?:お届け希望|到着希望日[:：])\s*\d/;

/** YYYY-MM-DD に暦日を足す（佐川は土日も配達するので営業日にはしない）。 */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 台帳 O 列の文字から発送日を読む。「済（納品・取付済み）」など発送日のない記録は null。 */
export function shippedDateFromStatus(status: string): string | null {
  const m = status.trim().match(/^発送(?:済み)?[\s　]*(\d{4})[/-](\d{2})[/-](\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

// カレンダーの画面で編集した予定は説明欄が HTML になるので、行に戻してから照合する。
function descriptionLines(description: string): string[] {
  return description
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .split('\n')
    .map((l) => l.trim());
}

/** どの予定を何日へ移すかを決める（カレンダーには触らない）。 */
export function planShipmentMoves(
  events: CalendarEventLite[],
  order: { orderRef: string; note: string; shippedIso: string },
): ShipmentMove[] {
  const { orderRef, note, shippedIso } = order;
  if (!orderRef) return [];
  // 「No.3」が「No.32」に当たらないよう、行全体の一致で見る。
  const keys = [`注文番号: ${orderRef}`, `Stripe Session: ${orderRef}`];
  const arrivalIso = addDaysIso(shippedIso, 1);

  const moves: ShipmentMove[] = [];
  for (const ev of events) {
    const date = ev.start?.date;
    const description = ev.description ?? '';
    if (!ev.id || !date) continue;
    if (!descriptionLines(description).some((l) => keys.includes(l))) continue;

    const summary = ev.summary ?? '';
    if (WORK_EVENT.test(summary)) {
      if (date > shippedIso) moves.push({ id: ev.id, date: shippedIso });
    } else if (ARRIVAL_EVENT.test(summary)) {
      if (HAS_ARRIVAL_DATE.test(note) || HAS_ARRIVAL_DATE.test(description)) continue;
      if (date !== arrivalIso) moves.push({ id: ev.id, date: arrivalIso });
    }
  }
  return moves;
}

/**
 * カレンダーを実際の発送日に合わせ、移した件数を返す。
 * 補助機能なので失敗しても例外は投げない（発送メール・台帳の記録を止めないため）。
 */
export async function alignCalendarToShipment(order: {
  orderRef: string;
  note: string;
  shippedIso: string;
}): Promise<number> {
  const keyJson = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const calendarId = process.env.GOOGLE_CALENDAR_ID;
  if (!keyJson || !calendarId || !order.orderRef) return 0;

  try {
    const { google } = await import('googleapis');
    const auth = new google.auth.GoogleAuth({
      credentials: JSON.parse(keyJson),
      scopes: ['https://www.googleapis.com/auth/calendar'],
    });
    const calendar = google.calendar({ version: 'v3', auth });

    // 全文検索（q）は注文番号の区切り方に左右されるため使わず、期間で取ってから注文番号で絞る。
    const res = await calendar.events.list({
      calendarId,
      timeMin: `${addDaysIso(order.shippedIso, -60)}T00:00:00+09:00`,
      timeMax: `${addDaysIso(order.shippedIso, 180)}T00:00:00+09:00`,
      singleEvents: true,
      maxResults: 2500,
      fields: 'items(id,summary,description,start)',
    });
    const moves = planShipmentMoves(res.data.items ?? [], order);
    await Promise.all(
      moves.map((m) =>
        calendar.events.patch({
          calendarId,
          eventId: m.id,
          requestBody: { start: { date: m.date }, end: { date: addDaysIso(m.date, 1) } },
        }),
      ),
    );
    console.log(`[shipment-calendar] ${order.orderRef}: moved ${moves.length} events to ${order.shippedIso}`);
    return moves.length;
  } catch (err) {
    console.error('[shipment-calendar] error:', order.orderRef, err instanceof Error ? err.message : err);
    return 0;
  }
}
