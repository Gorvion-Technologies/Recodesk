/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f7ff',
          100: '#e0effe',
          200: '#bae0fd',
          300: '#7cc7fb',
          400: '#36abf7',
          500: '#0c91e7',
          600: '#0073c5',
          700: '#005ca0',
          800: '#054e84',
          900: '#0a426d',
        },
      },
    },
  },
  plugins: [],
};
