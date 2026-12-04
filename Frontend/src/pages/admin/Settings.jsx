import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loading from '../../components/Loading';

const EMPTY_SRB = {
  enabled: false,
  mode: 'cloud',
  pos_id: '',
  pos_key: '',
  pos_user: '',
  pos_pass: '',
  api_url: 'https://pos.srb.gos.pk/ePOSGateway/v1/SalesInvoiceService.api',
  trans_type: 'Test',
  fallback_tax_rate: '15',
  ntn: '',
  pos_key_set: false,
  pos_pass_set: false,
};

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
  const [srb, setSrb] = useState(EMPTY_SRB);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPins, setSavingPins] = useState(false);
  const [savingSrb, setSavingSrb] = useState(false);
  const [testingSrb, setTestingSrb] = useState(false);
  const toast = useToast();

  useEffect(() => {
    Promise.all([api.get('/settings'), api.get('/srb/config')])
      .then(([settingsRes, srbRes]) => {
        setForm((prev) => ({ ...prev, ...settingsRes.data.data }));
        setSrb((prev) => ({
          ...prev,
          ...srbRes.data.data,
          pos_key: '',
          pos_pass: '',
        }));
      })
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

      <form
        className="panel form-grid two srb-settings"
        onSubmit={async (e) => {
          e.preventDefault();
          if (savingSrb) return;
          if (srb.enabled) {
            if (!String(srb.pos_id || '').trim()) {
              toast.error('POS ID is required when SRB is enabled');
              return;
            }
            if (!String(srb.ntn || '').trim()) {
              toast.error('Registered NTN is required when SRB is enabled');
              return;
            }
            if (srb.mode === 'cloud' && !String(srb.pos_user || '').trim()) {
              toast.error('POS_USER is required for Cloud API mode');
              return;
            }
            if (
              srb.mode === 'cloud' &&
              !srb.pos_pass_set &&
              !String(srb.pos_pass || '').trim()
            ) {
              toast.error('POS_PASS is required for Cloud API mode');
              return;
            }
          }
          const rate = Number(srb.fallback_tax_rate);
          if (Number.isNaN(rate) || rate < 0 || rate > 100) {
            toast.error('Fallback tax rate must be between 0 and 100');
            return;
          }
          setSavingSrb(true);
          try {
            const payload = {
              enabled: !!srb.enabled,
              mode: srb.mode === 'local' ? 'local' : 'cloud',
              pos_id: String(srb.pos_id || '').trim(),
              pos_user: String(srb.pos_user || '').trim(),
              api_url: String(srb.api_url || '').trim(),
              trans_type: srb.trans_type === 'Live' ? 'Live' : 'Test',
              fallback_tax_rate: rate,
              ntn: String(srb.ntn || '').trim(),
            };
            if (String(srb.pos_key || '').trim()) payload.pos_key = String(srb.pos_key).trim();
            if (String(srb.pos_pass || '').trim()) payload.pos_pass = String(srb.pos_pass).trim();
            const { data } = await api.put('/srb/config', payload);
            setSrb((prev) => ({
              ...prev,
              ...data.data,
              pos_key: '',
              pos_pass: '',
            }));
            toast.success(data.message || 'SRB settings saved');
          } catch (err) {
            toast.error(err.message);
          } finally {
            setSavingSrb(false);
          }
        }}
      >
        <div className="full srb-settings-head">
          <h3 style={{ marginBottom: '0.35rem' }}>SRB Integration</h3>
          <p className="muted-copy">
            Connect Mocca POS to Sindh Revenue Board e-invoicing. Credentials are encrypted and never
            shown again after saving. Eligible completed bills are submitted automatically when
            enabled.
          </p>
        </div>

        <div className="full srb-toggle-row">
          <div>
            <strong>Enable SRB Integration</strong>
            <small className="muted-copy">
              When ON, Confirm Bill &amp; KOT submits eligible invoices to SRB and prints the QR on
              the customer bill only.
            </small>
          </div>
          <label className="srb-switch">
            <input
              type="checkbox"
              checked={!!srb.enabled}
              onChange={(e) => setSrb({ ...srb, enabled: e.target.checked })}
            />
            <span className="srb-switch-track" aria-hidden="true" />
            <span className="srb-switch-label">{srb.enabled ? 'ON' : 'OFF'}</span>
          </label>
        </div>

        <label>
          Integration Mode
          <select
            value={srb.mode === 'local' ? 'local' : 'cloud'}
            onChange={(e) => {
              const mode = e.target.value;
              setSrb({
                ...srb,
                mode,
                api_url:
                  mode === 'local'
                    ? 'http://localhost:8282/pos/SalesInvoiceServices'
                    : 'https://pos.srb.gos.pk/ePOSGateway/v1/SalesInvoiceService.api',
              });
            }}
          >
            <option value="cloud">Cloud API</option>
            <option value="local">Local POS Connector</option>
          </select>
          <small className="muted-copy">
            Cloud calls SRB gateway with POS_USER / POS_PASS. Local uses the SRB connector on this
            machine.
          </small>
        </label>

        <label>
          Transaction Type
          <select
            value={srb.trans_type === 'Live' ? 'Live' : 'Test'}
            onChange={(e) => setSrb({ ...srb, trans_type: e.target.value })}
          >
            <option value="Test">Test</option>
            <option value="Live">Live</option>
          </select>
          <small className="muted-copy">Use Test until SRB approves production credentials.</small>
        </label>

        <label>
          POS ID
          <input
            value={srb.pos_id || ''}
            onChange={(e) => setSrb({ ...srb, pos_id: e.target.value.replace(/[^\d]/g, '') })}
            placeholder="Registered POS ID"
            inputMode="numeric"
          />
        </label>

        <label>
          Registered NTN
          <input
            value={srb.ntn || ''}
            onChange={(e) => setSrb({ ...srb, ntn: e.target.value })}
            placeholder="e.g. 1234567"
          />
          <small className="muted-copy">Stored without leading S or hyphen check digit.</small>
        </label>

        <label>
          POS Key
          <input
            type="password"
            autoComplete="new-password"
            value={srb.pos_key || ''}
            onChange={(e) => setSrb({ ...srb, pos_key: e.target.value })}
            placeholder={
              srb.pos_key_set ? '•••••••• (saved — enter new to replace)' : 'Optional POS key'
            }
          />
        </label>

        <label>
          Fallback Tax Rate (%)
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={srb.fallback_tax_rate}
            onChange={(e) => setSrb({ ...srb, fallback_tax_rate: e.target.value })}
          />
          <small className="muted-copy">
            Used only when an order has no usable tax rate. Live POS tax rules stay unchanged.
          </small>
        </label>

        <label>
          POS_USER
          <input
            value={srb.pos_user || ''}
            onChange={(e) => setSrb({ ...srb, pos_user: e.target.value })}
            placeholder="SRB POS username"
            autoComplete="off"
          />
        </label>

        <label>
          POS_PASS
          <input
            type="password"
            autoComplete="new-password"
            value={srb.pos_pass || ''}
            onChange={(e) => setSrb({ ...srb, pos_pass: e.target.value })}
            placeholder={
              srb.pos_pass_set ? '•••••••• (saved — enter new to replace)' : 'SRB POS password'
            }
          />
        </label>

        <label className="full">
          API URL
          <input
            value={srb.api_url || ''}
            onChange={(e) => setSrb({ ...srb, api_url: e.target.value })}
            placeholder="https://pos.srb.gos.pk/ePOSGateway/v1/SalesInvoiceService.api"
          />
        </label>

        <div className="full srb-actions">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={testingSrb || savingSrb}
            onClick={async () => {
              setTestingSrb(true);
              try {
                const { data } = await api.post('/srb/test-connection');
                if (data.success) toast.success(data.message || 'SRB connection successful');
                else toast.error(data.message || 'SRB connection failed');
              } catch (err) {
                toast.error(err.message || 'SRB connection failed');
              } finally {
                setTestingSrb(false);
              }
            }}
          >
            {testingSrb ? 'Testing...' : 'Test Connection'}
          </button>
          <button type="submit" className="btn btn-primary" disabled={savingSrb || testingSrb}>
            {savingSrb ? 'Saving...' : 'Save SRB Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
