import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#070b14',
          900: '#0b1220',
          850: '#0f1728',
          800: '#131d31',
          700: '#1d2a44'
        },
        brand: {
          300: '#6ee7c7',
          400: '#34d3ad',
          500: '#10b98f',
          600: '#059a75'
        }
      },
      boxShadow: {
        glow: '0 0 40px -12px rgba(16, 185, 143, 0.55)',
        panel: '0 24px 60px -30px rgba(0, 0, 0, 0.8)'
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' }
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' }
        }
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'pulse-soft': 'pulseSoft 2.4s ease-in-out infinite'
      }
    }
  },
  plugins: []
};

export default config;
