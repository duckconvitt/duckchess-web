/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        academy: {
          bg: '#091512',
          surface: '#10221d',
          card: '#142b24',
          border: '#1f3f36',
          emerald: '#10b981',
          gold: '#f59e0b',
          cream: '#f8f5ec',
        },
      },
      boxShadow: {
        glow: '0 0 30px rgba(16, 185, 129, 0.18)',
        gold: '0 0 28px rgba(245, 158, 11, 0.22)',
      },
    },
  },
  plugins: [],
};
