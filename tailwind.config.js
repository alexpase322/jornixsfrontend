const defaultTheme = require('tailwindcss/defaultTheme');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}", // Esto escanea todos los archivos .html y .ts dentro de la carpeta /src
  ],
  theme: {
    extend: {
      fontFamily: {
        // Loaded in src/index.html. System fonts take over if the web font is unavailable.
        sans: ['Geist', ...defaultTheme.fontFamily.sans],
        mono: ['"Geist Mono"', ...defaultTheme.fontFamily.mono],
        serif: ['"Instrument Serif"', ...defaultTheme.fontFamily.serif],
      },
      colors: {
        // The signed-in app is written with Tailwind's gray and blue. Both are re-tinted here
        // to the brand navy and accent, so any gray-* or blue-* class stays on palette.
        gray: {
          50: '#F5F7FB',
          100: '#E8ECF5',
          200: '#D3DAE8',
          300: '#B4BED3',
          400: '#929DB6',
          500: '#7885A1',
          600: '#24314D',
          700: '#172238',
          800: '#0E1628',
          900: '#070C18',
          950: '#04070E',
        },
        blue: {
          50: '#F1F5FF',
          100: '#E3EBFF',
          200: '#C9D9FF',
          300: '#A8C2FF',
          400: '#86A9FF',
          500: '#6B93F7',
          600: '#4A73E0',
          700: '#3558BD',
          800: '#27418C',
          900: '#1B2D61',
          950: '#111D40',
        },
        // Brand navy, taken from the Jornixs logo, as a scale of dark surfaces
        ink: {
          950: '#060A14',
          900: '#0A1020',
          800: '#101930',
          700: '#17233F',
          600: '#213052',
          500: '#2E4068',
        },
        // Text and line neutrals tinted toward the same navy
        mist: {
          50: '#F5F7FB',
          100: '#E8ECF5',
          200: '#D3DAE8',
          300: '#B4BED3',
          400: '#929DB6',
          500: '#727E99',
        },
        // The single accent of the public site
        accent: {
          200: '#C9D9FF',
          300: '#A8C2FF',
          400: '#86A9FF',
          500: '#6B93F7',
          600: '#4A73E0',
          700: '#3558BD',
        },
        // "Printed form" surfaces
        paper: {
          DEFAULT: '#F6F3EC',
          line: '#D9D3C4',
          ink: '#22283A',
        },
      },
      boxShadow: {
        // Shadows carry the navy of the page instead of plain black
        panel: '0 1px 0 0 rgba(255,255,255,0.06) inset, 0 24px 60px -24px rgba(2,6,18,0.9), 0 8px 24px -12px rgba(2,6,18,0.7)',
        float: '0 1px 0 0 rgba(255,255,255,0.08) inset, 0 40px 80px -32px rgba(2,6,18,0.95), 0 14px 32px -16px rgba(20,40,90,0.55)',
        paper: '0 30px 60px -28px rgba(2,6,18,0.9), 0 10px 24px -14px rgba(2,6,18,0.6)',
        card: '0 1px 0 0 rgba(255,255,255,0.05) inset, 0 18px 44px -26px rgba(2,6,18,0.85)',
      },
      keyframes: {
        'float-a': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
          '50%': { transform: 'translate3d(0, -10px, 0)' },
        },
        'float-b': {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
          '50%': { transform: 'translate3d(0, 8px, 0) rotate(0.4deg)' },
        },
        'rise-in': {
          '0%': { opacity: '0', transform: 'translate3d(0, 18px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'translate3d(0, 10px, 0) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0) scale(1)' },
        },
        'slide-in': {
          '0%': { opacity: '0', transform: 'translate3d(16px, 0, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        'slide-down': {
          '0%': { opacity: '0', transform: 'translate3d(0, -8px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease-out both',
        'scale-in': 'scale-in 0.28s cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-in': 'slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-down': 'slide-down 0.25s cubic-bezier(0.16, 1, 0.3, 1) both',
        'float-a': 'float-a 7s ease-in-out infinite',
        'float-b': 'float-b 9s ease-in-out infinite',
        'rise-in': 'rise-in 0.8s cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [],
}
