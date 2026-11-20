import { useEffect, useState, useRef } from 'react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';
import OrderDocuments from './OrderDocuments';

export default function PosPrinterSettings({ open, onClose, onSaved }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printers, setPrinters] = useState([]);
  const [billPrinterId, setBillPrinterId] = useState('');
  const [kotPrinterId, setKotPrinterId] = useState('');
  const [printMode, setPrintMode] = useState('separate');
  const [paperSizeBill, setPaperSizeBill] = useState('80mm');
  const [paperSizeKot, setPaperSizeKot] = useState('80mm');
  const [testOrder, setTestOrder] = useState(null);
  const [testPrinter, setTestPrinter] = useState(null);
  const [restaurant, setRestaurant] = useState({});
  const docsRef = useRef(null);

  async function load() {
    setLoading(true);
    try {
      const [cfgRes, settingsRes] = await Promise.all([
        api.get('/printers-config'),
        api.get('/settings'),
      ]);
      const cfg = cfgRes.data.data;
      setPrinters(cfg.printers || []);
      setBillPrinterId(cfg.billPrinterId || '');
      setKotPrinterId(cfg.kotPrinterId || '');
      setPrintMode(cfg.printMode || 'separate');
      setRestaurant({
        name: settingsRes.data.data.restaurant_name,
        address: settingsRes.data.data.address,
        phone: settingsRes.data.data.phone,
        receipt_footer: settingsRes.data.data.receipt_footer,
      });
      const bill = cfg.billPrinter || cfg.printers?.[0];
      const kot = cfg.kotPrinter || cfg.printers?.[0];
      if (bill?.paper_size) setPaperSizeBill(bill.paper_size);
      if (kot?.paper_size) setPaperSizeKot(kot.paper_size);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) load();
  }, [open]);

  async function ensurePrinter(role, paperSize, currentId) {
    if (currentId) {
      await api.put(`/printers/${currentId}`, {
        paper_size: paperSize,
        printer_role: role === 'bill' ? 'bill' : 'kot',
      });
      return currentId;
    }
    const { data } = await api.post('/printers', {
      name: role === 'bill' ? 'Bill Printer' : 'KOT Printer',
      paper_size: paperSize,
      printer_name: 'Browser Default',
      printer_role: role,
      is_default: role === 'bill',
      auto_print: true,
      copies: 1,
    });
    return data.data.id;
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const billId = await ensurePrinter('bill', paperSizeBill, billPrinterId);
      const kotId = await ensurePrinter('kot', paperSizeKot, kotPrinterId || billPrinterId);
      const { data } = await api.put('/printers-config', {
        bill_printer_id: billId,
        kot_printer_id: kotId,
        print_mode: printMode,
      });
      toast.success('Printer settings saved');
      onSaved?.(data.data);
      onClose?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function runTest(kind) {
    try {
      const id = kind === 'kot' ? kotPrinterId || billPrinterId : billPrinterId || kotPrinterId;
      if (!id) {
        toast.error('Select a printer first');
        return;
      }
      const { data } = await api.get(`/printers/${id}/test`);
      setTestPrinter(data.data.printer);
      setRestaurant(data.data.restaurant);
      setTestOrder(data.data.sampleOrder);
      setTimeout(async () => {
        try {
          if (kind === 'kot') await docsRef.current?.printKot();
          else if (kind === 'bill') await docsRef.current?.printBill();
          else await docsRef.current?.reprint();
          toast.success(`${kind.toUpperCase()} test print opened`);
        } catch (err) {
          toast.error(err.message || 'Test print failed');
        }
      }, 180);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <>
      <Modal open={open} title="POS Printer Settings" onClose={onClose} wide>
        {loading ? (
          <p className="muted-copy">Loading printer configuration...</p>
        ) : (
          <form className="form-grid two" onSubmit={save}>
            <label>
              Bill printer
              <select value={billPrinterId} onChange={(e) => setBillPrinterId(e.target.value)}>
                <option value="">Create / use default</option>
                {printers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.paper_size})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bill paper size
              <select value={paperSizeBill} onChange={(e) => setPaperSizeBill(e.target.value)}>
                <option value="80mm">80mm thermal</option>
                <option value="58mm">58mm thermal</option>
              </select>
            </label>
            <label>
              KOT printer
              <select value={kotPrinterId} onChange={(e) => setKotPrinterId(e.target.value)}>
                <option value="">Same as bill / create</option>
                {printers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.paper_size})
                  </option>
                ))}
              </select>
            </label>
            <label>
              KOT paper size
              <select value={paperSizeKot} onChange={(e) => setPaperSizeKot(e.target.value)}>
                <option value="80mm">80mm thermal</option>
                <option value="58mm">58mm thermal</option>
              </select>
            </label>
            <label className="full">
              Print mode
              <select value={printMode} onChange={(e) => setPrintMode(e.target.value)}>
                <option value="separate">Separate Bill & KOT (recommended)</option>
                <option value="combined">Combined single printout</option>
              </select>
            </label>
            <div className="row-actions full">
              <button type="button" className="btn btn-ghost" onClick={() => runTest('bill')}>
                Test Bill
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => runTest('kot')}>
                Test KOT
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => runTest('both')}>
                Test Both
              </button>
            </div>
            <button type="submit" className="btn btn-primary full" disabled={saving}>
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        )}
      </Modal>

      <OrderDocuments
        ref={docsRef}
        order={testOrder}
        printer={testPrinter}
        billPrinter={testPrinter}
        kotPrinter={testPrinter}
        restaurant={restaurant}
        printMode={printMode}
      />
    </>
  );
}
