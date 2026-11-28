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
        },
        mint: {
          100: '#e9fff4',
          200: '#c9ffe2',
          300: '#9bf7c7',
          400: '#6ef0a8',
          500: '#3ee58a',
          600: '#1fcb72',
          700: '#16a45c'
        },
        night: {
          950: '#04090a',
          900: '#070f10',
          850: '#0a1416',
          800: '#0e1a1c'
        }
      },
      boxShadow: {
        glow: '0 0 40px -12px rgba(16, 185, 143, 0.55)',
        panel: '0 24px 60px -30px rgba(0, 0, 0, 0.8)',
        mint: '0 18px 60px -22px rgba(62, 229, 138, 0.55)',
        'mint-sm': '0 10px 30px -14px rgba(62, 229, 138, 0.65)'
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' }
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' }
        },
        marquee: {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-50%)' }
        },
        marqueeReverse: {
          from: { transform: 'translateX(-50%)' },
          to: { transform: 'translateX(0)' }
        },
        gradientX: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' }
        },
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0) rotate(0deg)' },
          '50%': { transform: 'translateY(-16px) rotate(2deg)' }
        },
        glowPulse: {
          '0%, 100%': { opacity: '0.45', transform: 'scale(1)' },
          '50%': { opacity: '0.8', transform: 'scale(1.06)' }
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' }
        },
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        fadeDown: {
          from: { opacity: '0', transform: 'translateY(-10px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        scaleIn: {
          from: { opacity: '0', transform: 'scale(0.96)' },
          to: { opacity: '1', transform: 'scale(1)' }
        },
        slideInRight: {
          from: { opacity: '0', transform: 'translateX(16px)' },
          to: { opacity: '1', transform: 'translateX(0)' }
        },
        slideInLeft: {
          from: { opacity: '0', transform: 'translateX(-16px)' },
          to: { opacity: '1', transform: 'translateX(0)' }
        },
        dash: {
          to: { strokeDashoffset: '-120' }
        },
        spinSlow: {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' }
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(600%)' }
        },
        pingSlow: {
          '0%': { transform: 'scale(1)', opacity: '0.55' },
          '80%, 100%': { transform: 'scale(2.1)', opacity: '0' }
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' }
        }
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'pulse-soft': 'pulseSoft 2.4s ease-in-out infinite',
        marquee: 'marquee 38s linear infinite',
        'marquee-reverse': 'marqueeReverse 44s linear infinite',
        'gradient-x': 'gradientX 7s ease infinite',
        'float-slow': 'floatSlow 9s ease-in-out infinite',
        'glow-pulse': 'glowPulse 5s ease-in-out infinite',
        blink: 'blink 1.1s step-end infinite',
        'fade-in': 'fadeIn 0.35s ease-out both',
        'fade-up': 'fadeUp 0.45s cubic-bezier(0.22,1,0.36,1) both',
        'fade-down': 'fadeDown 0.35s cubic-bezier(0.22,1,0.36,1) both',
        'scale-in': 'scaleIn 0.35s cubic-bezier(0.22,1,0.36,1) both',
        'slide-in-right': 'slideInRight 0.4s cubic-bezier(0.22,1,0.36,1) both',
        'slide-in-left': 'slideInLeft 0.35s cubic-bezier(0.22,1,0.36,1) both',
        dash: 'dash 6s linear infinite',
        'spin-slow': 'spinSlow 26s linear infinite',
        scan: 'scan 5s linear infinite',
        'ping-slow': 'pingSlow 2.8s cubic-bezier(0, 0, 0.2, 1) infinite',
        shimmer: 'shimmer 1.8s ease-in-out infinite'
      }
    }
  },
  plugins: []
};

export default config;
