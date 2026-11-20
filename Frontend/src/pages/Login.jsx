import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Delete, Shield, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import BrandLogo from '../components/BrandLogo';

export default function Login() {
  const [role, setRole] = useState('cashier');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pinInputRef = useRef(null);
  const pinRef = useRef('');
  const roleRef = useRef('cashier');
  const submittingRef = useRef(false);
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  useEffect(() => {
    pinRef.current = pin;
  }, [pin]);

  useEffect(() => {
    roleRef.current = role;
    pinInputRef.current?.focus();
  }, [role]);

  function normalizePin(value) {
    return String(value || '').replace(/\D/g, '').slice(0, 8);
  }

  function press(digit) {
    setPin((p) => {
      const next = normalizePin(p + digit);
      pinRef.current = next;
      return next;
    });
    pinInputRef.current?.focus();
  }

  async function handleSubmit(e) {
    e?.preventDefault();
    if (submittingRef.current) return;

    const typed = normalizePin(pinInputRef.current?.value || pinRef.current || pin);
    pinRef.current = typed;
    setPin(typed);

    if (typed.length < 4) {
      toast.error('Enter a valid 4–8 digit PIN');
      pinInputRef.current?.focus();
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const user = await login(roleRef.current, typed);
      toast.success(`Welcome, ${user.name}`);
      navigate(user.role === 'admin' ? '/admin' : '/pos', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Invalid PIN');
      pinRef.current = '';
      setPin('');
      pinInputRef.current?.focus();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (submittingRef.current) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
        return;
      }

      const tag = e.target?.tagName?.toLowerCase();
      const isPinField = e.target === pinInputRef.current;

      if (isPinField) {
        if (e.key === 'Escape') {
          e.preventDefault();
          pinRef.current = '';
          setPin('');
        }
        // Allow native digit typing in the PIN input; Enter handled above
        return;
      }

      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) {
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        press(e.key);
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        setPin((p) => {
          const next = p.slice(0, -1);
          pinRef.current = next;
          return next;
        });
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
        e.preventDefault();
        pinRef.current = '';
        setPin('');
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // handleSubmit uses refs for latest pin/role
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="login-page login-page-branded"
      style={{ backgroundImage: "url('/loginpage.png')" }}
    >
      <div className="login-scrim" />

      <div className="login-panel compact">
        <div className="login-card glass animate-fade-up">
          <div className="login-brand-block">
            <BrandLogo size={72} className="login-logo" />
            <h1>Welcome back</h1>
            <p>Select a role and enter your secure PIN</p>
          </div>

          <form onSubmit={handleSubmit} autoComplete="off">
            <div className="role-grid" role="group" aria-label="Select role">
              <button
                type="button"
                className={`role-card ${role === 'cashier' ? 'active' : ''}`}
                onClick={() => {
                  setRole('cashier');
                  roleRef.current = 'cashier';
                  pinRef.current = '';
                  setPin('');
                }}
              >
                <div className="role-icon cashier">
                  <UserRound size={18} />
                </div>
                <div className="role-copy">
                  <strong>Cashier</strong>
                  <span>Orders</span>
                </div>
              </button>
              <button
                type="button"
                className={`role-card ${role === 'admin' ? 'active' : ''}`}
                onClick={() => {
                  setRole('admin');
                  roleRef.current = 'admin';
                  pinRef.current = '';
                  setPin('');
                }}
              >
                <div className="role-icon admin">
                  <Shield size={18} />
                </div>
                <div className="role-copy">
                  <strong>Admin</strong>
                  <span>Manage</span>
                </div>
              </button>
            </div>

            <div className="pin-field">
              <input
                id="pin-input"
                ref={pinInputRef}
                className="pin-input"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="current-password"
                maxLength={8}
                value={pin}
                placeholder="••••"
                aria-label="PIN code"
                onChange={(e) => {
                  const next = normalizePin(e.target.value);
                  pinRef.current = next;
                  setPin(next);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
              />
              <div className="pin-field-actions">
                <button
                  type="button"
                  className="icon-btn soft"
                  onClick={() => {
                    setShowPin((v) => !v);
                    pinInputRef.current?.focus();
                  }}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                >
                  {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
                <button
                  type="button"
                  className="icon-btn soft"
                  onClick={() => {
                    pinRef.current = '';
                    setPin('');
                    pinInputRef.current?.focus();
                  }}
                  aria-label="Clear PIN"
                >
                  <Delete size={16} />
                </button>
              </div>
            </div>

            <div className="pin-pad compact" aria-label="PIN keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`pin-key ${key === 'C' || key === '⌫' ? 'muted-key' : ''}`}
                  onClick={() => {
                    if (key === 'C') {
                      pinRef.current = '';
                      setPin('');
                    } else if (key === '⌫') {
                      setPin((p) => {
                        const next = p.slice(0, -1);
                        pinRef.current = next;
                        return next;
                      });
                    } else press(key);
                  }}
                >
                  {key}
                </button>
              ))}
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Signing in...' : `Sign in as ${role === 'admin' ? 'Admin' : 'Cashier'}`}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
