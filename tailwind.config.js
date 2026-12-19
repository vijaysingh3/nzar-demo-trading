/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0B0F14',
        card: '#121821',
        cardBorder: '#1F2937',
        elevated: '#1A222E',
        nav: '#0F151E',
        bull: '#00C875',
        bear: '#FF3B5C',
        gold: '#F5B700',
        t1: '#F3F4F6',
        t2: '#9CA3AF',
        t3: '#6B7280'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif']
      }
    }
  },
  plugins: []
};
