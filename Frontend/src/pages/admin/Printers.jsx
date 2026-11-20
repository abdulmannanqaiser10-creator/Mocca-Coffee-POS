import { useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';
import ReceiptPrinter from '../../components/ReceiptPrinter';

const empty = {
  name: '',
  paper_size: '80mm',
  printer_name: 'Browser Default',
  is_default: false,
  show_logo: true,
  show_address: true,
  show_tax_breakdown: true,
  footer_text: 'Thank you for dining with us!',
  auto_print: true,
  copies: 1,
  printer_role: 'both',
};

export default function Printers() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testOrder, setTestOrder] = useState(null);
  const [testPrinter, setTestPrinter] = useState(null);
  const [restaurant, setRestaurant] = useState({});
  const receiptRef = useRef(null);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get('/printers');
      setRows(data.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/printers/${editingId}`, form);
        toast.success('Printer updated');
      } else {
        await api.post('/printers', form);
        toast.success('Printer created');
      }
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(id) {
    if (!confirm('Delete this printer profile?')) return;
    try {
      await api.delete(`/printers/${id}`);
      toast.success('Printer deleted');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function testPrint(id) {
    try {
      const { data } = await api.get(`/printers/${id}/test`);
      setTestPrinter(data.data.printer);
      setRestaurant(data.data.restaurant);
      setTestOrder({
        ...data.data.sampleOrder,
        items: data.data.sampleOrder.items,
      });
      setTimeout(async () => {
        try {
          await receiptRef.current?.print();
          toast.success('Test print dialog opened');
        } catch (err) {
          toast.error(err.message || 'Test print failed');
        }
      }, 150);
    } catch (err) {
      toast.error(err.message);
    }
  }

  if (loading) return <Loading />;

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Printer Settings</h3>
          <p>Configure 58mm / 80mm thermal receipt layouts</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditingId(null);
            setForm(empty);
            setOpen(true);
          }}
        >
          Add Printer
        </button>
      </div>

      <div className="card-grid">
        {rows.map((row) => (
          <div key={row.id} className="panel">
            <div className="row-between">
              <h4>{row.name}</h4>
              {row.is_default && <span className="badge ok">Default</span>}
            </div>
            <p>
              Paper: <strong>{row.paper_size}</strong>
            </p>
            <p>Device: {row.printer_name || 'Browser Default'}</p>
            <small>
              Auto-print: {row.auto_print ? 'On' : 'Off'} · Copies: {row.copies}
            </small>
            <div className="row-actions">
              <button type="button" className="btn btn-ghost" onClick={() => testPrint(row.id)}>
                Test Print
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setEditingId(row.id);
                  setForm({
                    name: row.name,
                    paper_size: row.paper_size,
                    printer_name: row.printer_name || 'Browser Default',
                    is_default: row.is_default,
                    show_logo: row.show_logo,
                    show_address: row.show_address,
                    show_tax_breakdown: row.show_tax_breakdown,
                    footer_text: row.footer_text || '',
                    auto_print: row.auto_print,
                    copies: row.copies,
                    printer_role: row.printer_role || 'both',
                  });
                  setOpen(true);
                }}
              >
                Edit
              </button>
              <button type="button" className="btn btn-ghost danger-text" onClick={() => remove(row.id)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} title={editingId ? 'Edit Printer' : 'New Printer'} onClose={() => setOpen(false)} wide>
        <form className="form-grid two" onSubmit={save}>
          <label>
            Name
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label>
            Paper size
            <select value={form.paper_size} onChange={(e) => setForm({ ...form, paper_size: e.target.value })}>
              <option value="58mm">58mm thermal</option>
              <option value="80mm">80mm thermal</option>
            </select>
          </label>
          <label>
            Printer role
            <select
              value={form.printer_role}
              onChange={(e) => setForm({ ...form, printer_role: e.target.value })}
            >
              <option value="both">Bill & KOT</option>
              <option value="bill">Bill only</option>
              <option value="kot">KOT only</option>
            </select>
          </label>
          <label className="full">
            Printer selection
            <input
              value={form.printer_name}
              onChange={(e) => setForm({ ...form, printer_name: e.target.value })}
              placeholder="Browser Default / device name"
            />
          </label>
          <label className="full">
            Footer text
            <input
              value={form.footer_text}
              onChange={(e) => setForm({ ...form, footer_text: e.target.value })}
            />
          </label>
          <label>
            Copies
            <input
              type="number"
              min="1"
              max="5"
              value={form.copies}
              onChange={(e) => setForm({ ...form, copies: Number(e.target.value) })}
            />
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
            />
            Default printer
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.auto_print}
              onChange={(e) => setForm({ ...form, auto_print: e.target.checked })}
            />
            Auto-print after checkout
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.show_logo}
              onChange={(e) => setForm({ ...form, show_logo: e.target.checked })}
            />
            Show logo
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.show_address}
              onChange={(e) => setForm({ ...form, show_address: e.target.checked })}
            />
            Show address
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.show_tax_breakdown}
              onChange={(e) => setForm({ ...form, show_tax_breakdown: e.target.checked })}
            />
            Show tax breakdown
          </label>
          <button type="submit" className="btn btn-primary full" disabled={saving}>
            {saving ? 'Saving...' : 'Save Printer'}
          </button>
        </form>
      </Modal>

      <ReceiptPrinter
        ref={receiptRef}
        order={testOrder}
        printer={testPrinter}
        restaurant={restaurant}
      />
    </div>
  );
}
