/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  // Avoid clobbering the existing POS design system.
  important: '.mocca-app',
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        mocca: {
          cream: '#FBF1E6',
          cream2: '#F6E6D4',
          surface: '#FFF8F0',
          border: '#E8D5BF',
          primary: '#6B3A1E',
          primaryDark: '#5C2E12',
          ink: '#3B2314',
          muted: '#8A6F5A',
          tan: '#F1E0CB',
          soft: '#F7EBD9',
        },
      },
      fontFamily: {
        logo: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        script: ['Allura', 'cursive'],
      },
      boxShadow: {
        mocca: '0 6px 20px rgba(107, 58, 30, 0.12)',
        'mocca-lg': '0 14px 36px rgba(107, 58, 30, 0.16)',
      },
      borderRadius: {
        card: '18px',
        pill: '999px',
        input: '16px',
      },
      maxWidth: {
        phone: '480px',
      },
    },
  },
  plugins: [],
};
