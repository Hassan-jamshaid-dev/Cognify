/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#10264A',
          dark: '#091A35',
        },
        electric: '#2864C5',
        mist: '#EAF1FF',
        canvas: '#F7F9FD',
        line: '#DCE5F5',
        bolt: '#FFC247',
        ink: '#14284B',
        muted: '#66758D',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 10px 30px rgba(16, 38, 74, 0.06)',
      },
      borderRadius: {
        card: '20px',
      },
    },
  },
  plugins: [],
}
