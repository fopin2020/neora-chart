/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Pretendard', 'Noto Sans KR', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        serif: ['Gowun Batang', 'Noto Serif KR', 'serif'],
        mono: ['JetBrains Mono', 'Menlo', 'monospace']
      },
      colors: {
        cream: {
          50: '#fdfbf6',
          100: '#faf6ec',
          200: '#f3ecda'
        },
        moss: {
          50: '#f3f6f0',
          100: '#e3ebdd',
          200: '#c7d6bd',
          300: '#a3b89b',
          400: '#7e9676',
          500: '#5e7857',
          600: '#475e44',
          700: '#384c37',
          800: '#2d3d2d',
          900: '#243024'
        }
      }
    }
  },
  plugins: []
};
