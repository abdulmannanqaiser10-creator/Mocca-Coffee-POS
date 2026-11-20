import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loading from '../../components/Loading';

export default function Settings() {
  const [form, setForm] = useState({
    restaurant_name: '',
    address: '',
    phone: '',
    tax_rate: '0.08',
    currency: 'PKR',
    currency_symbol: 'Rs.',
    receipt_header: '',
    receipt_footer: '',
    owner_email: 'moccadaraz@gmail.com',
    owner_email_enabled: 'true',
    smtp_user: 'moccadaraz@gmail.com',
    smtp_pass: '',
    smtp_pass_set: 'false',
  });
  const [pins, setPins] = useState({ admin_pin: '', cashier_pin: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPins, setSavingPins] = useState(false);
  const toast = useToast();

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => setForm((prev) => ({ ...prev, ...res.data.data })))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        currency: form.currency || 'PKR',
        currency_symbol: form.currency_symbol || 'Rs.',
        // Default/reference only — live tax is payment-based (cash 8%, card 15%)
        tax_rate: String(form.tax_rate || '0.08'),
      };
      // Do not overwrite stored App Password with an empty field.
      if (!String(payload.smtp_pass || '').trim()) delete payload.smtp_pass;
      delete payload.smtp_pass_set;
      const { data } = await api.put('/settings', payload);
      setForm((prev) => ({
        ...prev,
        ...data.data,
        smtp_pass: '',
      }));
      toast.success('Settings saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function savePins(e) {
    e.preventDefault();
    if (!pins.admin_pin && !pins.cashier_pin) {
      toast.error('Enter at least one new PIN');
      return;
    }
    if (pins.admin_pin && !/^\d{4,8}$/.test(pins.admin_pin)) {
      toast.error('Admin PIN must be 4–8 digits');
      return;
    }
    if (pins.cashier_pin && !/^\d{4,8}$/.test(pins.cashier_pin)) {
      toast.error('Cashier PIN must be 4–8 digits');
      return;
    }
    setSavingPins(true);
    try {
      const payload = {};
      if (pins.admin_pin) payload.admin_pin = pins.admin_pin;
      if (pins.cashier_pin) payload.cashier_pin = pins.cashier_pin;
      const { data } = await api.put('/staff/pins', payload);
      toast.success(data.message || 'PIN(s) updated');
      setPins({ admin_pin: '', cashier_pin: '' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPins(false);
    }
  }

  if (loading) return <Loading />;

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Settings</h3>
          <p>Restaurant profile, PINs and receipt defaults</p>
        </div>
      </div>

      <form className="panel form-grid two" onSubmit={save}>
        <label>
          Restaurant name
          <input
            value={form.restaurant_name}
            onChange={(e) => setForm({ ...form, restaurant_name: e.target.value })}
          />
        </label>
        <label>
          Phone
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </label>
        <label className="full">
          Address
          <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </label>
        <label>
          Default tax reference
          <input
            value={form.tax_rate}
            onChange={(e) => setForm({ ...form, tax_rate: e.target.value })}
          />
          <small className="muted-copy">Live POS tax: Cash 15% · Card 8%</small>
        </label>
        <label>
          Currency
          <input value={form.currency || 'PKR'} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
        </label>
        <label>
          Currency symbol
          <input
            value={form.currency_symbol}
            onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
          />
        </label>
        <label>
          Receipt header
          <input
            value={form.receipt_header}
            onChange={(e) => setForm({ ...form, receipt_header: e.target.value })}
          />
        </label>
        <label>
          Receipt footer note
          <input
            value={form.receipt_footer}
            onChange={(e) => setForm({ ...form, receipt_footer: e.target.value })}
          />
        </label>
        <label>
          Owner notification email
          <input
            type="email"
            value={form.owner_email || ''}
            onChange={(e) => setForm({ ...form, owner_email: e.target.value })}
            placeholder="moccadaraz@gmail.com"
          />
        </label>
        <label>
          Owner emails enabled
          <select
            value={form.owner_email_enabled === 'false' ? 'false' : 'true'}
            onChange={(e) => setForm({ ...form, owner_email_enabled: e.target.value })}
          >
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </select>
        </label>
        <label>
          Gmail SMTP user
          <input
            type="email"
            value={form.smtp_user || ''}
            onChange={(e) => setForm({ ...form, smtp_user: e.target.value })}
            placeholder="moccadaraz@gmail.com"
          />
        </label>
        <label>
          Gmail App Password
          <input
            type="password"
            autoComplete="new-password"
            value={form.smtp_pass || ''}
            onChange={(e) => setForm({ ...form, smtp_pass: e.target.value })}
            placeholder={
              form.smtp_pass_set === 'true'
                ? '•••••••• (saved — enter new to replace)'
                : '16-character Google App Password'
            }
          />
          <small className="muted-copy">
            Google Account → Security → 2-Step Verification → App passwords. Normal Gmail
            passwords are rejected by SMTP.
          </small>
        </label>
        <button type="submit" className="btn btn-primary full" disabled={saving}>
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      <form className="panel form-grid two" onSubmit={savePins}>
        <div className="full">
          <h3 style={{ marginBottom: '0.35rem' }}>Change PIN</h3>
          <p className="muted-copy">
            Update Admin and/or Cashier login PINs. PINs are hashed securely and apply immediately.
          </p>
        </div>
        <label>
          New Admin PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={8}
            placeholder="4–8 digits"
            value={pins.admin_pin}
            onChange={(e) =>
              setPins({ ...pins, admin_pin: e.target.value.replace(/\D/g, '').slice(0, 8) })
            }
          />
        </label>
        <label>
          New Cashier PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={8}
            placeholder="4–8 digits"
            value={pins.cashier_pin}
            onChange={(e) =>
              setPins({ ...pins, cashier_pin: e.target.value.replace(/\D/g, '').slice(0, 8) })
            }
          />
        </label>
        <button type="submit" className="btn btn-primary full" disabled={savingPins}>
          {savingPins ? 'Updating PINs...' : 'Save PIN Changes'}
        </button>
      </form>

      <div className="panel form-grid">
        <div className="full">
          <h3 style={{ marginBottom: '0.35rem' }}>Dashboard Statistics</h3>
          <p className="muted-copy">
            Reset dashboard counters to zero for a fresh start. Historical orders are kept; only
            dashboard/report aggregates start from this moment.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost danger-text full"
          onClick={async () => {
            if (
              !confirm(
                'Reset dashboard statistics to zero? Past orders are not deleted — only stats start fresh.'
              )
            ) {
              return;
            }
            try {
              const { data } = await api.post('/reports/dashboard/reset');
              toast.success(data.message || 'Dashboard reset');
            } catch (err) {
              toast.error(err.message);
            }
          }}
        >
          Reset Dashboard Stats to Zero
        </button>
      </div>
    </div>
  );
}
