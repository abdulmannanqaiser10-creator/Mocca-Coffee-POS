import { forwardRef, useImperativeHandle, useRef } from 'react';
import { formatPKR, CURRENCY_SYMBOL } from '../utils/currency';

const ReceiptPrinter = forwardRef(function ReceiptPrinter(
  { order, printer, restaurant, symbol = CURRENCY_SYMBOL },
  ref
) {
  const areaRef = useRef(null);

  useImperativeHandle(ref, () => ({
    print() {
      return new Promise((resolve, reject) => {
        try {
          const content = areaRef.current;
          if (!content) throw new Error('Receipt content missing');

          const paper = printer?.paper_size === '58mm' ? '58mm' : '80mm';
          const width = paper === '58mm' ? '220px' : '302px';
          const win = window.open('', '_blank', 'width=420,height=720');
          if (!win) {
            reject(new Error('Pop-up blocked. Allow pop-ups to print receipts.'));
            return;
          }

          win.document.write(`<!DOCTYPE html><html><head><title>Receipt ${order?.order_number || ''}</title>
            <style>
              @page { margin: 4mm; size: ${paper === '58mm' ? '58mm' : '80mm'} auto; }
              body { margin: 0; font-family: 'Courier New', monospace; color: #111; }
              .receipt { width: ${width}; max-width: 100%; margin: 0 auto; font-size: ${paper === '58mm' ? '11px' : '12px'}; }
              .center { text-align: center; }
              .bold { font-weight: 700; }
              .row { display: flex; justify-content: space-between; gap: 8px; }
              .muted { opacity: 0.75; }
              .line { border-top: 1px dashed #333; margin: 8px 0; }
              .item-name { flex: 1; }
              h1 { font-size: 16px; margin: 0 0 4px; }
            </style></head><body>${content.innerHTML}</body></html>`);
          win.document.close();

          win.onload = () => {
            setTimeout(() => {
              try {
                win.focus();
                win.print();
                win.close();
                resolve(true);
              } catch (err) {
                reject(err);
              }
            }, 250);
          };
        } catch (err) {
          reject(err);
        }
      });
    },
  }));

  if (!order) return null;

  const showAddress = printer?.show_address !== false;
  const showTax = printer?.show_tax_breakdown !== false;
  const money = (n) => formatPKR(n, { symbol });

  return (
    <div className="receipt-hidden" aria-hidden="true">
      <div ref={areaRef}>
        <div className="receipt">
          <div className="center">
            {printer?.show_logo !== false && <div className="bold">☕</div>}
            <h1>{restaurant?.name || 'Mocca Restaurant'}</h1>
            {showAddress && restaurant?.address && <div className="muted">{restaurant.address}</div>}
            {showAddress && restaurant?.phone && <div className="muted">{restaurant.phone}</div>}
          </div>
          <div className="line" />
          <div className="row"><span>Order</span><span className="bold">{order.order_number}</span></div>
          <div className="row"><span>Date</span><span>{new Date(order.created_at).toLocaleString()}</span></div>
          {order.cashier_name && <div className="row"><span>Cashier</span><span>{order.cashier_name}</span></div>}
          {order.customer_name && <div className="row"><span>Customer</span><span>{order.customer_name}</span></div>}
          <div className="line" />
          {(order.items || []).map((item) => (
            <div key={item.id || `${item.item_name}-${item.quantity}`} style={{ marginBottom: 6 }}>
              <div className="row">
                <span className="item-name">{item.item_name}</span>
                <span>{money(item.line_total)}</span>
              </div>
              <div className="muted">{item.quantity} × {money(item.unit_price)}</div>
            </div>
          ))}
          <div className="line" />
          <div className="row"><span>Subtotal</span><span>{money(order.subtotal)}</span></div>
          {Number(order.discount_amount) > 0 && (
            <div className="row"><span>Discount</span><span>-{money(order.discount_amount)}</span></div>
          )}
          {showTax && (
            <div className="row">
              <span>Sales Tax ({(Number(order.tax_rate || 0) * 100).toFixed(0)}%)</span>
              <span>{money(order.tax_amount)}</span>
            </div>
          )}
          <div className="row bold"><span>TOTAL</span><span>{money(order.total)}</span></div>
          <div className="row"><span>Paid ({order.payment_method})</span><span>{money(order.amount_paid)}</span></div>
          <div className="row"><span>Change</span><span>{money(order.change_due)}</span></div>
          <div className="line" />
          <div className="center bold">Thank you for dining at Mocca!</div>
          <div className="center muted" style={{ marginTop: 6, lineHeight: 1.35 }}>
            Powered By LexcoreSolutions
            <br />
            +923202100438
            <br />
            lexcoresolutions.com
          </div>
        </div>
      </div>
    </div>
  );
});

export default ReceiptPrinter;
