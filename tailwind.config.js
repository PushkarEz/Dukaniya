/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FBF8F1',
        ink: '#1C1B17',
        muted: '#5B5A52',
        borderWarm: '#E7E2D6',
        brandGreen: {
          DEFAULT: '#166534',
          dark: '#14532D',
        },
        marigold: {
          DEFAULT: '#F5B700',
          tint: '#FDF0C4',
        },
        danger: {
          DEFAULT: '#B42318',
          bg: '#FEE4E2',
        },
        amberWarn: {
          border: '#E0A800',
          bg: '#FFF8E1',
        },
      },
      fontFamily: {
        heading: ['"Baloo 2"', 'sans-serif'],
        body: ['"Mukta"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};