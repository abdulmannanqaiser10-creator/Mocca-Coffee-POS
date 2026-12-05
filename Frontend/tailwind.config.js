/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  important: '.mocca-app',
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        mocca: {
          cream: '#F6EEE3',
          cream2: '#EFE3D2',
          surface: '#FFFDF9',
          border: '#EADBC6',
          primary: '#6B4423',
          primaryMid: '#9A6B3A',
          primaryDark: '#54341A',
          ink: '#2B1D12',
          muted: '#7A6652',
          accent: '#F3E3CB',
          eyebrow: '#8B5E34',
          soft: '#F7EBD9',
          disabled: '#BFA68C',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        mocca: '0 8px 24px rgba(107, 68, 35, 0.10)',
        'mocca-lg': '0 16px 40px rgba(107, 68, 35, 0.14)',
        'mocca-btn': '0 10px 22px rgba(107, 68, 35, 0.22)',
      },
      borderRadius: {
        card: '24px',
        hero: '32px',
        pill: '999px',
        input: '18px',
      },
      maxWidth: {
        desk: '1180px',
        phone: '480px',
      },
    },
  },
  plugins: [],
};
