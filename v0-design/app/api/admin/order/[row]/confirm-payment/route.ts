import { NextRequest, NextResponse } from 'next/server';
import { LEDGER_SHEET_ID, updateOrderNote } from '@/lib/order-ledger';
import { getScheduleDates, formatDateISO, formatDateJa } from '@/lib/business-days';
import { decodeSeizuCell, type SeizuLink } from '@/lib/seizu-links';

export const runtime = 'nodejs';

/**
 * 銀行振込注文の「入金確認」処理（Phase 2）。/admin/orders の入金確認ボタンが呼ぶ。
 * 対象は L 列が「入金待ち」の行。サイトの銀行振込注文（B=銀行振込）と、
 * 見積→請求書で振込を受ける手動受注（/api/manual-order の awaiting_payment）の両方。
 *
 * 処理:
 *   ① 受注台帳の該当行を読む
 *   ② 入金確認日を起点に制作スケジュールを計算し、Google カレンダーに 4 イベント登録
 *      （制作開始 / 制作完了予定 / 発送予定 / 到着予定）— カード決済 webhook と同じ粒度
 *   ③ L 列「入金待ち」→「入金確認 YYYY/MM/DD」に更新（他列・数式列には触れない）
 *   ④ お客様へ「制作開始のご案内」メールを送信（Resend・ベストエフォート）
 *      台帳 R 列に制作図リンクがあれば「寸法図」ボタンを付ける
 *      ただし K 列が「MF請求書」で始まる注文（見積→MF請求書→振込）は送らない。
 *      Claude が MF で領収書を作り、日程入りメールの下書きに添付して蠣﨑さんが送るため（二重送信防止）
 *   ⑤ 工房へ「入金確認・制作図」メール（制作図リンク・スケジュール）
 *
 * 認証は middleware.ts の Basic 認証で済むためここでは追加チェックしない。
 * 発送済み(O列)はこのボタンでは触らない（入金確認 = 制作着手であり発送ではないため）。
 */

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function todayJST(): string {
  return new Date()
    .toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' })
    .replace(/-/g, '/');
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ row: string }> },
) {
  const { row: rowParam } = await context.params;
  const row = Number(rowParam);
  if (!Number.isInteger(row) || row < 2) {
    return NextResponse.json({ ok: false, error: 'row must be an integer >= 2' }, { status: 400 });
  }

  const keyJson = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!keyJson) {
    return NextResponse.json({ ok: false, error: 'ledger not configured' }, { status: 503 });
  }

  const { google } = await import('googleapis');

  // ── ① 行を読む ──
  let r: string[];
  try {
    const auth = new google.auth.GoogleAuth({
      credentials: JSON.parse(keyJson),
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });
    const sheets = google.sheets({ version: 'v4', auth });
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: LEDGER_SHEET_ID,
      range: `A${row}:R${row}`,
    });
    const got = res.data.values?.[0];
    if (!got) {
      return NextResponse.json({ ok: false, error: `row ${row} is empty` }, { status: 404 });
    }
    r = got.map((v) => String(v ?? ''));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[confirm-payment] read error:', message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }

  const channel = r[1] ?? '';   // B 区分
  const customer = r[2] ?? '';  // C 顧客名
  const prefecture = (r[3] ?? '').trim(); // D 都道府県
  const address = (r[4] ?? '').trim();    // E 住所（銀行振込は「〒xxx-xxxx 住所」）
  const email = r[5] ?? '';     // F メール
  const phone = (r[6] ?? '').trim();      // G 電話
  const product = r[7] ?? '';   // H 商品
  const spec = r[8] ?? '';      // I 仕様
  const orderRef = r[10] ?? ''; // K 注文番号
  const note = r[11] ?? '';     // L メモ
  const seizuLinks: SeizuLink[] = decodeSeizuCell(r[17] ?? ''); // R 制作図リンク

  // 入金待ちでない行（カード決済・確認済み）は誤操作防止のため弾く。
  if (!note.includes('入金待ち')) {
    return NextResponse.json({ ok: false, error: 'この注文は入金待ちではありません（確認済みの可能性）' }, { status: 400 });
  }

  // 特急かどうかは仕様欄から判定（bank-order が「特急配送/通常配送」を記録）。
  const isRush = /特急/.test(spec);
  const confirmedDate = todayJST();

  // ── ② カレンダー登録（入金確認日を起点）──
  const now = new Date();
  const schedule = getScheduleDates(now, isRush);
  let eventsCreated = 0;
  const calendarId = process.env.GOOGLE_CALENDAR_ID;
  if (calendarId) {
    try {
      const calAuth = new google.auth.GoogleAuth({
        credentials: JSON.parse(keyJson),
        scopes: ['https://www.googleapis.com/auth/calendar'],
      });
      const calendar = google.calendar({ version: 'v3', auth: calAuth });
      const rush = isRush ? '【特急】' : '';
      const description = [
        `商品: ${product}`,
        `仕様: ${spec}`,
        `お客様: ${customer}`,
        `注文番号: ${orderRef}`,
        `区分: ${channel}・銀行振込（入金確認 ${confirmedDate}）`,
      ].join('\n');
      const events = [
        { summary: `${rush}制作開始 — ${product}`, date: formatDateISO(schedule.productionStart) },
        { summary: `${rush}制作完了予定 — ${product}`, date: formatDateISO(schedule.productionComplete) },
        { summary: `${rush}発送予定 — ${product}`, date: formatDateISO(schedule.shippingDate) },
        { summary: `${rush}到着予定 — ${product}`, date: formatDateISO(schedule.arrivalDate) },
      ];
      await Promise.all(events.map((ev) =>
        calendar.events.insert({
          calendarId,
          requestBody: {
            summary: ev.summary,
            description,
            start: { date: ev.date },
            end: { date: ev.date },
          },
        }),
      ));
      eventsCreated = events.length;
    } catch (err) {
      console.error('[confirm-payment] calendar error:', err instanceof Error ? err.message : err);
      // カレンダー失敗でも台帳更新・メールは続行（後で手動登録できる）
    }
  } else {
    console.log('[confirm-payment] GOOGLE_CALENDAR_ID not set, skipping calendar');
  }

  // ── ③ L 列を「入金待ち」→「入金確認 日付」に更新（他のメモは残す）──
  const newNote = note.replace(/入金待ち/g, `入金確認 ${confirmedDate}`);
  try {
    await updateOrderNote(row, newNote);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[confirm-payment] note update error:', message);
    return NextResponse.json(
      { ok: false, error: `台帳の更新に失敗しました: ${message}` },
      { status: 500 },
    );
  }

  const apiKey = process.env.RESEND_API_KEY;
  const fromAddress = process.env.CONTACT_FROM || 'IRONWORKS ado <onboarding@resend.dev>';
  const seizuButtons = (text: string) => seizuLinks
    .map((l) => `<div style="margin:8px 0;"><a href="${esc(l.url)}" style="display:inline-block;background:#b8860b;color:#fff;text-decoration:none;padding:10px 20px;border-radius:6px;font-size:13px;">${esc(text)} — ${esc(l.label)}</a></div>`)
    .join('');

  // ── ④ お客様へ制作開始メール（ベストエフォート）──
  let emailSent = false;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const isInvoiceOrder = orderRef.startsWith('MF請求書');
  if (validEmail && !isInvoiceOrder) {
    try {
      if (!apiKey) throw new Error('RESEND_API_KEY not set');

      const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><style>
body{font-family:'Helvetica Neue',Arial,sans-serif;background:#f3f4f6;color:#333;margin:0;padding:0;}
.wrap{max-width:600px;margin:32px auto;background:#fff;border:1px solid #e5e7eb;}
.header{background:#1a1612;color:#f5f5f5;padding:24px 32px;}
.header h1{font-size:13px;letter-spacing:0.3em;text-transform:uppercase;margin:0;font-weight:400;}
.header span{color:#b8860b;}.body{padding:32px;font-size:14px;line-height:1.9;color:#444;}
.body p{margin:0 0 16px;}.card{border:1px solid #e5e7eb;border-left:3px solid #b8860b;border-radius:6px;padding:8px 20px;margin:16px 0;}
.row{border-bottom:1px solid #f0ebe4;padding:10px 0;display:flex;gap:16px;}
.row:last-child{border-bottom:none;}.label{color:#888;font-size:12px;min-width:120px;}.value{font-size:14px;color:#222;flex:1;}
.footer{background:#1a1612;padding:18px 32px;text-align:center;}.footer p{font-size:11px;color:#888;margin:0;}</style>
</head><body><div class="wrap">
<div class="header"><h1>IRONWORKS <span>ado</span> — 制作開始のご案内</h1></div>
<div class="body">
<p>${esc(customer)} 様</p>
<p>ご入金を確認いたしました。誠にありがとうございます。これより制作・発送の手配を開始いたします。</p>
<div class="card">
<div class="row"><span class="label">ご注文番号</span><span class="value">${esc(orderRef)}</span></div>
<div class="row"><span class="label">商品</span><span class="value">${esc(product)}</span></div>
<div class="row"><span class="label">制作完了予定</span><span class="value">${esc(formatDateJa(schedule.productionComplete))}</span></div>
<div class="row"><span class="label">発送予定</span><span class="value">${esc(formatDateJa(schedule.shippingDate))}</span></div>
<div class="row"><span class="label">到着予定（目安）</span><span class="value">${esc(formatDateJa(schedule.arrivalDate))}</span></div>
</div>
${seizuLinks.length ? `<p style="margin-top:24px;"><strong>ご注文の寸法図</strong><br>手すりの長さと座金の位置をご確認いただけます。画面の「PDF保存 / 印刷」から保存もできます。お気づきの点があれば、お早めにこのメールへご返信ください。</p>
${seizuButtons('寸法図を見る')}` : ''}
<p>発送の際は、追跡番号を添えて改めてご連絡いたします。<br>※日程は目安です。制作状況により前後する場合がございます。</p>
</div>
<div class="footer"><p>© IRONWORKS ado / 鍛鉄工房ZEST — ado@tantetuzest.com</p><p>TEL 070-3817-0659</p></div>
</div></body></html>`;

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: fromAddress,
          to: [email],
          subject: `【IRONWORKS ado】ご入金を確認しました（制作開始のご案内）${orderRef}`,
          html,
        }),
      });
      emailSent = res.ok;
    } catch (err) {
      console.error('[confirm-payment] email error (台帳は更新済み):', err instanceof Error ? err.message : err);
    }
  }

  // ── ⑤ 工房へ入金確認・制作図メール（ベストエフォート）──
  let workshopSent = false;
  try {
    if (!apiKey) throw new Error('RESEND_API_KEY not set');
    const workshopTo = process.env.CONTACT_TO_EMAIL || 'ado@tantetuzest.com';
    // 住所: E 列に都道府県が含まれていればそのまま、なければ D 列を補う（〒の後ろに入れる）
    let fullAddress = address;
    if (prefecture && !address.includes(prefecture)) {
      const m = address.match(/^(〒\s*[\d０-９－‐ー-]+)\s*(.*)$/);
      fullAddress = m
        ? `${m[1]} ${prefecture}${m[2]}`
        : [prefecture, address].filter(Boolean).join('');
    }
    const rowsHtml = ([
      ['注文番号', orderRef],
      ['お客様', `${customer} 様`],
      ['住所', fullAddress || '（台帳に記入なし）'],
      ['電話', phone || '（台帳に記入なし）'],
      ['区分', channel],
      ['商品', product],
      ['仕様', spec],
      ['入金確認', confirmedDate],
      ['制作完了予定', formatDateJa(schedule.productionComplete)],
      ['発送予定', formatDateJa(schedule.shippingDate)],
      ['お客様へのメール', isInvoiceOrder
        ? '自動送信なし（請求書の取引：Claude が領収書つきの下書きを作成）'
        : emailSent ? '制作開始メール送信済み' : '未送信（メールアドレスなし・送信失敗）'],
    ] as Array<[string, string]>)
      .map(([k, v]) => `<tr><td style="color:#888;font-size:12px;padding:6px 12px 6px 0;white-space:nowrap;vertical-align:top;">${esc(k)}</td><td style="font-size:14px;padding:6px 0;">${esc(v)}</td></tr>`)
      .join('');
    const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"></head>
<body style="font-family:'Helvetica Neue',Arial,sans-serif;background:#f3f4f6;margin:0;padding:24px;">
<div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;padding:24px 28px;">
<p style="font-size:13px;letter-spacing:0.2em;color:#b8860b;margin:0 0 12px;">入金確認 → 制作開始</p>
<table style="border-collapse:collapse;">${rowsHtml}</table>
${seizuLinks.length ? `<p style="margin:20px 0 4px;font-size:14px;"><strong>制作図</strong></p>${seizuButtons('制作図を開く')}` : '<p style="margin-top:20px;font-size:13px;color:#888;">この注文には制作図リンクがありません（台帳 R 列が空）。</p>'}
</div></body></html>`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: fromAddress,
        to: [workshopTo],
        subject: `【入金確認${seizuLinks.length ? '・制作図' : ''}】${product} — ${customer}様`,
        html,
      }),
    });
    workshopSent = res.ok;
  } catch (err) {
    console.error('[confirm-payment] workshop email error:', err instanceof Error ? err.message : err);
  }

  console.log(`[confirm-payment] row ${row} ${orderRef} confirmed: events=${eventsCreated} email=${emailSent} workshop=${workshopSent} seizu=${seizuLinks.length}`);
  return NextResponse.json(
    { ok: true, row, status: newNote, eventsCreated, emailSent, invoiceOrder: isInvoiceOrder, workshopSent, seizuLinks: seizuLinks.length },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
