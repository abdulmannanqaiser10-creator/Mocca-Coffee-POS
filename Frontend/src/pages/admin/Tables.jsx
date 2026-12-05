import { useEffect, useState } from 'react';
import { LayoutGrid, ExternalLink, Copy, QrCode, MoreHorizontal } from 'lucide-react';
import QRCode from 'qrcode';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/Modal';
import Loading from '../../components/Loading';

export default function Tables() {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [menuFor, setMenuFor] = useState(null);
  const [qrTable, setQrTable] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get('/tables');
      setTables(data.data || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openUrl(table) {
    if (!table?.public_url) {
      toast.error('Public URL missing');
      return;
    }
    window.open(table.public_url, '_blank', 'noopener,noreferrer');
  }

  async function copyUrl(table) {
    if (!table?.public_url) {
      toast.error('Public URL missing');
      return;
    }
    try {
      await navigator.clipboard.writeText(table.public_url);
      toast.success('URL copied');
    } catch {
      toast.error('Could not copy URL');
    }
    setMenuFor(null);
  }

  async function showQr(table) {
    setMenuFor(null);
    setQrTable(table);
    setQrDataUrl('');
    setQrLoading(true);
    try {
      const url = await QRCode.toDataURL(table.public_url, {
        width: 280,
        margin: 2,
        color: { dark: '#3d2619', light: '#ffffff' },
      });
      setQrDataUrl(url);
    } catch (err) {
      toast.error(err.message || 'Failed to generate QR');
      setQrTable(null);
    } finally {
      setQrLoading(false);
    }
  }

  return (
    <div className="stack-lg">
      <div className="page-toolbar">
        <div>
          <h3>Tables</h3>
          <p>Digital menu links and QR codes for dining tables</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={load}>
          Refresh
        </button>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="card-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
          {tables.map((table) => (
            <div key={table.id || table.table_number} className="panel" style={{ position: 'relative' }}>
              <div className="panel-head">
                <h3>
                  <LayoutGrid size={18} style={{ display: 'inline', marginRight: 6 }} />
                  {table.name || `Table ${table.table_number}`}
                </h3>
                <span className={`badge ${table.is_active ? 'ok' : 'off'}`}>
                  {table.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <p style={{ color: 'var(--muted)', fontSize: '0.88rem', wordBreak: 'break-all' }}>
                {table.public_url || table.public_path || '—'}
              </p>
              <div className="row-actions" style={{ marginTop: '1rem', position: 'relative' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setMenuFor(menuFor === table.table_number ? null : table.table_number)}
                >
                  <MoreHorizontal size={16} /> Actions
                </button>
                {menuFor === table.table_number && (
                  <div
                    className="panel"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      zIndex: 5,
                      minWidth: 180,
                      marginTop: 4,
                      padding: '0.4rem',
                      boxShadow: 'var(--shadow)',
                    }}
                  >
                    <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => openUrl(table)}>
                      <ExternalLink size={14} /> Open URL
                    </button>
                    <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => copyUrl(table)}>
                      <Copy size={14} /> Copy URL
                    </button>
                    <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start' }} onClick={() => showQr(table)}>
                      <QrCode size={14} /> Generate QR Code
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {!tables.length && <div className="empty-state panel">No tables configured</div>}
        </div>
      )}

      <Modal
        open={!!qrTable}
        title={`QR · ${qrTable?.name || `Table ${qrTable?.table_number || ''}`}`}
        onClose={() => {
          setQrTable(null);
          setQrDataUrl('');
        }}
      >
        <div style={{ textAlign: 'center' }}>
          {qrLoading && <Loading label="Generating QR..." />}
          {!qrLoading && qrDataUrl && (
            <>
              <img src={qrDataUrl} alt="Table QR code" style={{ width: 280, height: 280, margin: '0 auto' }} />
              <p style={{ color: 'var(--muted)', marginTop: '0.75rem', wordBreak: 'break-all', fontSize: '0.85rem' }}>
                {qrTable?.public_url}
              </p>
              <div className="modal-actions" style={{ justifyContent: 'center', marginTop: '1rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => openUrl(qrTable)}>
                  <ExternalLink size={14} /> Open menu
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
