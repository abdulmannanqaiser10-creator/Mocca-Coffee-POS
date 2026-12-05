import { forwardRef, useImperativeHandle, useRef } from 'react';
import { formatPKR, CURRENCY_SYMBOL } from '../utils/currency';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanItemName(item) {
  const raw = item.item_name || '';
  return String(raw).replace(/\s*\([^)]*\)\s*$/, '').trim() || raw;
}

function itemSize(item) {
  // Only show a size on Bill/KOT when the stored item name includes a size label
  // (multi-size selections). Single-size items keep size_name for pricing/audit
  // but must not print a redundant "(Regular)" style label.
  const raw = String(item.item_name || '');
  const fromName = (raw.match(/\(([^)]+)\)\s*$/) || [])[1] || '';
  if (fromName) return fromName;
  return '';
}

function thermalStyles(paper = '80mm') {
  const width = paper === '58mm' ? '200px' : '280px';
  const base = paper === '58mm' ? '12px' : '13.5px';
  return `
    @page { margin: 2.5mm; size: ${paper === '58mm' ? '58mm' : '80mm'} auto; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-family: "Courier New", Courier, monospace;
      font-weight: 700;
      font-size: ${base};
      line-height: 1.3;
    }
    .doc {
      width: ${width};
      max-width: 100%;
      margin: 0 auto;
      color: #000;
    }
    .center { text-align: center; }
    .bold, strong, b { font-weight: 900; color: #000; }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      margin: 2px 0;
    }
    .muted { color: #111; font-weight: 700; }
    .line {
      border: none;
      border-top: 2px solid #000;
      margin: 7px 0;
      height: 0;
    }
    .dash {
      border: none;
      border-top: 2px dashed #000;
      margin: 7px 0;
      height: 0;
    }
    .item-name { flex: 1; font-weight: 900; word-break: break-word; overflow-wrap: anywhere; }
    .qty { font-weight: 900; min-width: 2em; flex-shrink: 0; }
    .price { font-weight: 900; white-space: nowrap; flex-shrink: 0; }
    .block { margin: 0 0 8px; }
    .note {
      font-weight: 800;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
      max-width: 100%;
      margin-top: 2px;
      line-height: 1.25;
    }
    h1 {
      font-size: ${paper === '58mm' ? '15px' : '17px'};
      margin: 2px 0 3px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      font-weight: 900;
    }
    h2 {
      font-size: ${paper === '58mm' ? '14px' : '15px'};
      margin: 0 0 2px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      font-weight: 900;
    }
    .total-row {
      font-size: ${paper === '58mm' ? '14px' : '15.5px'};
      font-weight: 900;
      margin-top: 4px;
    }
    .badge {
      display: inline-block;
      border: 2px solid #000;
      padding: 2px 8px;
      font-weight: 900;
      letter-spacing: 0.06em;
      margin-top: 2px;
    }
  `;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapPrintDocument(title, bodyHtml, paper = '80mm') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${title}</title>
    <style>${thermalStyles(paper)}</style>
  </head><body>${bodyHtml}</body></html>`;
}

function itemNotes(item) {
  const raw = item?.notes ?? item?.note ?? item?.special_instructions ?? '';
  const text = String(raw || '').trim();
  return text || '';
}

function buildKotHtml(order, restaurant) {
  const rows = (order.items || [])
    .map((item) => {
      const size = itemSize(item);
      const notes = itemNotes(item);
      return `<div class="block">
        <div class="row">
          <span class="qty">${escapeHtml(item.quantity)}x</span>
          <span class="item-name">${escapeHtml(cleanItemName(item))}</span>
        </div>
        ${size ? `<div class="muted">SIZE: ${escapeHtml(size)}</div>` : ''}
        ${notes ? `<div class="note">NOTE: ${escapeHtml(notes)}</div>` : ''}
      </div>`;
    })
    .join('');

  return `<div class="doc">
    <div class="center">
      <h2>KITCHEN ORDER TICKET</h2>
      <div class="bold">${restaurant?.name || 'MOCCA'}</div>
      <div class="badge">KOT</div>
    </div>
    <div class="line"></div>
    <div class="row"><span>Order</span><span class="bold">${order.order_number}</span></div>
    <div class="row"><span>Time</span><span class="bold">${new Date(order.created_at).toLocaleString()}</span></div>
    ${order.cashier_name ? `<div class="row"><span>Cashier</span><span class="bold">${order.cashier_name}</span></div>` : ''}
    <div class="dash"></div>
    ${rows}
    <div class="line"></div>
    <div class="center bold">*** END KOT ***</div>
  </div>`;
}

function buildSrbBillBlock(order) {
  const qrLink = order?.srb_qr_code_link || order?.srb?.qr_code_link || '';
  const srbNo = order?.srb_invoice_id || order?.srb?.srb_invoice_id || '';
  if (!qrLink && !srbNo) return '';
  const qrImg = qrLink
    ? `<div style="margin:8px 0 4px;text-align:center;">
        <img
          src="https://api.qrserver.com/v1/create-qr-code/?size=140x140&ecc=M&margin=2&data=${encodeURIComponent(qrLink)}"
          width="120"
          height="120"
          alt="SRB QR"
          style="display:inline-block;width:120px;height:120px;"
        />
      </div>
      <div class="center muted" style="font-size:10px;">Scan QR to verify</div>`
    : '';
  return `<div class="dash"></div>
    <div class="center bold">SRB INVOICE</div>
    ${srbNo ? `<div class="center bold" style="margin-top:3px;word-break:break-all;">${srbNo}</div>` : ''}
    ${qrImg}`;
}

function buildBillHtml(order, printer, restaurant, symbol) {
  const money = (n) => formatPKR(n, { symbol });
  const showAddress = printer?.show_address !== false;
  const showTax = printer?.show_tax_breakdown !== false;
  const rows = (order.items || [])
    .map((item) => {
      const size = itemSize(item);
      const notes = itemNotes(item);
      return `<div class="block">
        <div class="row">
          <span class="item-name">${escapeHtml(cleanItemName(item))}</span>
          <span class="price">${money(item.line_total)}</span>
        </div>
        <div class="muted">${escapeHtml(item.quantity)} x ${money(item.unit_price)}${size ? `  |  ${escapeHtml(size)}` : ''}</div>
        ${notes ? `<div class="note">Note: ${escapeHtml(notes)}</div>` : ''}
      </div>`;
    })
    .join('');

  const taxLabel = `Sales Tax (${(Number(order.tax_rate || 0) * 100).toFixed(0)}%)`;

  return `<div class="doc">
    <div class="center">
      <h1>${restaurant?.name || 'MOCCA'}</h1>
      <div class="bold">CUSTOMER BILL RECEIPT</div>
      ${showAddress && restaurant?.address ? `<div class="muted">${restaurant.address}</div>` : ''}
      ${showAddress && restaurant?.phone ? `<div class="muted">${restaurant.phone}</div>` : ''}
    </div>
    <div class="line"></div>
    <div class="row"><span>Bill #</span><span class="bold">${order.order_number}</span></div>
    <div class="row"><span>Date</span><span class="bold">${new Date(order.created_at).toLocaleString()}</span></div>
    ${order.cashier_name ? `<div class="row"><span>Cashier</span><span class="bold">${order.cashier_name}</span></div>` : ''}
    ${order.customer_name ? `<div class="row"><span>Customer</span><span class="bold">${order.customer_name}</span></div>` : ''}
    <div class="dash"></div>
    ${rows}
    <div class="line"></div>
    <div class="row"><span>Subtotal</span><span class="bold">${money(order.subtotal)}</span></div>
    ${Number(order.discount_amount) > 0 || Number(order.reward_discount_amount) > 0 ? `<div class="row"><span>Discount</span><span class="bold">-${money(Math.max(0, Number(order.discount_amount || 0) - Number(order.reward_discount_amount || 0)))}</span></div>` : ''}
    ${Number(order.reward_discount_amount) > 0 ? `<div class="row"><span>Rewards 5%</span><span class="bold">-${money(order.reward_discount_amount)}</span></div>` : ''}
    ${showTax ? `<div class="row"><span>${taxLabel}</span><span class="bold">${money(order.tax_amount)}</span></div>` : ''}
    <div class="row total-row"><span>TOTAL</span><span>${money(order.total)}</span></div>
    <div class="row"><span>Paid (${order.payment_method || 'cash'})</span><span class="bold">${money(order.amount_paid)}</span></div>
    <div class="row"><span>Change</span><span class="bold">${money(order.change_due)}</span></div>
    ${buildSrbBillBlock(order)}
    <div class="line"></div>
    <div class="center bold">Thank you for dining at Mocca!</div>
    <div class="center muted" style="margin-top:6px;font-weight:700;line-height:1.35;">
      Powered By LexcoreSolutions<br/>
      +923202100438<br/>
      lexcoresolutions.com
    </div>
  </div>`;
}

/**
 * Hidden-iframe print: no pop-up, no blank "Preparing…" tab, and a hard
 * timeout so Confirm Bill & KOT can never hang forever on the print dialog.
 */
function printViaIframe(title, html, paper, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', title);
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText =
      'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(iframe);

    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      try {
        iframe.contentWindow?.removeEventListener('afterprint', onAfterPrint);
      } catch {
        /* ignore */
      }
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
      if (err) reject(err);
      else resolve(true);
    };

    const onAfterPrint = () => finish();
    const safetyTimer = setTimeout(() => finish(), timeoutMs);

    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        finish(new Error(`Failed to prepare ${title} for printing`));
        return;
      }
      doc.open();
      doc.write(wrapPrintDocument(title, html, paper));
      doc.close();
      iframe.contentWindow.addEventListener('afterprint', onAfterPrint);
      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          // Some browsers never fire afterprint; safetyTimer still resolves.
        } catch (err) {
          finish(new Error(err.message || `Failed to print ${title}`));
        }
      }, 200);
    } catch (err) {
      finish(new Error(err.message || `Failed to print ${title}`));
    }
  });
}

async function printSingle(title, html, paper) {
  await printViaIframe(title, html, paper);
}

/** Print KOT first, then Bill — iframe-based, timeout-guarded, no pop-up hang. */
async function printKotThenBill({ kotHtml, billHtml, kotPaper, billPaper, orderNumber }) {
  await printViaIframe(`KOT ${orderNumber}`, kotHtml, kotPaper);
  await delay(120);
  await printViaIframe(`Bill ${orderNumber}`, billHtml, billPaper);
  return { kot: true, bill: true };
}

const OrderDocuments = forwardRef(function OrderDocuments(
  { order, printer, billPrinter, kotPrinter, restaurant, symbol = CURRENCY_SYMBOL },
  ref
) {
  const printedFor = useRef(null);
  const printingLock = useRef(false);

  useImperativeHandle(
    ref,
    () => ({
      async printAll(options = {}) {
        const activeOrder = options.order || order;
        if (!activeOrder) throw new Error('Order missing');
        if (printingLock.current) {
          return { skipped: true, reason: 'in-progress', printed: { kot: false, bill: false } };
        }
        if (printedFor.current === activeOrder.id && !options.force) {
          return { skipped: true, printed: { kot: false, bill: false } };
        }

        printingLock.current = true;
        try {
          const kotPaper = (kotPrinter || printer)?.paper_size === '58mm' ? '58mm' : '80mm';
          const billPaper = (billPrinter || printer)?.paper_size === '58mm' ? '58mm' : '80mm';
          const kotHtml = buildKotHtml(activeOrder, restaurant);
          const billHtml = buildBillHtml(activeOrder, billPrinter || printer, restaurant, symbol);

          // Always: KOT first, then Customer Bill — both from one Confirm click.
          const printed = await printKotThenBill({
            kotHtml,
            billHtml,
            kotPaper,
            billPaper,
            orderNumber: activeOrder.order_number,
          });

          printedFor.current = activeOrder.id;
          return { skipped: false, printed };
        } finally {
          printingLock.current = false;
        }
      },
      async printBill() {
        if (!order) throw new Error('Order missing');
        if (printingLock.current) throw new Error('A print job is already running');
        printingLock.current = true;
        try {
          const paper = (billPrinter || printer)?.paper_size === '58mm' ? '58mm' : '80mm';
          const html = buildBillHtml(order, billPrinter || printer, restaurant, symbol);
          await printSingle(`Bill ${order.order_number}`, html, paper);
          return { skipped: false, printed: { bill: true } };
        } finally {
          printingLock.current = false;
        }
      },
      async printKot() {
        if (!order) throw new Error('Order missing');
        if (printingLock.current) throw new Error('A print job is already running');
        printingLock.current = true;
        try {
          const paper = (kotPrinter || printer)?.paper_size === '58mm' ? '58mm' : '80mm';
          const html = buildKotHtml(order, restaurant);
          await printSingle(`KOT ${order.order_number}`, html, paper);
          return { skipped: false, printed: { kot: true } };
        } finally {
          printingLock.current = false;
        }
      },
      async reprint() {
        if (!order) throw new Error('Order missing');
        printedFor.current = null;
        return this.printAll({ force: true });
      },
    }),
    [order, printer, billPrinter, kotPrinter, restaurant, symbol]
  );

  return (
    <div className="receipt-hidden" aria-hidden="true">
      {order ? (
        <>
          <div dangerouslySetInnerHTML={{ __html: buildKotHtml(order, restaurant) }} />
          <div
            dangerouslySetInnerHTML={{
              __html: buildBillHtml(order, billPrinter || printer, restaurant, symbol),
            }}
          />
        </>
      ) : null}
    </div>
  );
});

export default OrderDocuments;
