/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#23395B',
          light: '#324F7A',
          dark: '#1A2B45',
          50: '#EEF2F7',
          100: '#D9E2EC',
        },
        secondary: {
          DEFAULT: '#5AA6A6',
          light: '#74B8B8',
          dark: '#438585',
          50: '#EFF7F7',
          100: '#D6ECEC',
        },
        background: '#F5F7FA',
        surface: '#FFFFFF',
        ink: {
          DEFAULT: '#263238',
          muted: '#546E7A',
          light: '#78909C',
        },
        success: {
          DEFAULT: '#2E9D68',
          light: '#E8F6EF',
          dark: '#237A50',
        },
        warning: {
          DEFAULT: '#E9A23B',
          light: '#FDF4E6',
          dark: '#B87B1F',
        },
        danger: {
          DEFAULT: '#D9534F',
          light: '#FBECEB',
          dark: '#B53835',
        },
        border: '#E2E8F0',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(35, 57, 91, 0.06), 0 1px 2px rgba(35, 57, 91, 0.04)',
        'card-hover': '0 4px 12px rgba(35, 57, 91, 0.08), 0 2px 4px rgba(35, 57, 91, 0.04)',
      },
    },
  },
  plugins: [],
};
