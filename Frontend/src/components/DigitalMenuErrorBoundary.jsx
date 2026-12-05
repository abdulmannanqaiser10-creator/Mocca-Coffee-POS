import { Component } from 'react';

export default class DigitalMenuErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Digital Menu crashed', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            background: 'linear-gradient(180deg,#fbf7f1,#f1e8db)',
            color: '#2b1d12',
            fontFamily: 'Inter, system-ui, sans-serif',
            textAlign: 'center',
          }}
        >
          <div style={{ maxWidth: 420 }}>
            <h1 style={{ fontFamily: 'Georgia, serif', fontSize: 28, margin: 0 }}>Menu hiccup</h1>
            <p style={{ color: '#7a6652', marginTop: 12 }}>
              Something went wrong loading the digital menu. Please refresh the page.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                marginTop: 18,
                border: 0,
                borderRadius: 999,
                padding: '12px 22px',
                background: 'linear-gradient(135deg,#9a6b3a,#6b4423)',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Refresh
            </button>
            <pre
              style={{
                marginTop: 16,
                textAlign: 'left',
                fontSize: 11,
                color: '#8b5e34',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {String(this.state.error?.message || this.state.error)}
            </pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
