/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#F4F7FB',
          100: '#E6EDF6',
          200: '#C8D7EA',
          300: '#9BB4D4',
          400: '#6489B8',
          500: '#3B6398',
          600: '#254877',
          700: '#1B3860',
          800: '#122949',
          900: '#0B1F3A',
          950: '#071426',
        },
        teal: {
          50: '#EEFBFB',
          100: '#D4F3F4',
          200: '#ADE7E9',
          300: '#76D4D8',
          400: '#35BCC3',
          500: '#14A0A8',
          600: '#0E828A',
          700: '#0D676F',
          800: '#10535A',
          900: '#12454B',
          950: '#062C31',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        display: [
          '"Plus Jakarta Sans"',
          'Inter',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(11, 31, 58, 0.04), 0 8px 24px -12px rgba(11, 31, 58, 0.08)',
        'card-hover':
          '0 2px 6px rgba(11, 31, 58, 0.06), 0 14px 32px -12px rgba(11, 31, 58, 0.14)',
        focus: '0 0 0 3px rgba(20, 160, 168, 0.22)',
      },
    },
  },
  plugins: [],
};
