/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    screens: {
      xs: '420px',
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        cyber: {
          bg: '#04070a',
          deep: '#020406',
          panel: '#0a1218',
          card: '#0d171e',
          raise: '#121f28',
          border: '#1c3340',
          line: '#163029',
          ink: '#d6efe4',
          mu: '#86a396',
          dim: '#4f665c',
          green: '#3dffa2',
          cyan: '#4de1ff',
          red: '#ff4a68',
          danger: '#ff4a68',
          amber: '#ffb53d',
          yellow: '#ffb53d',
        },
      },
      fontFamily: {
        hud: ['"Chakra Petch"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        'glow-cyan': '0 0 12px rgba(77, 225, 255, 0.45), 0 0 28px rgba(77, 225, 255, 0.15)',
        'glow-green': '0 0 12px rgba(61, 255, 162, 0.45), 0 0 28px rgba(61, 255, 162, 0.15)',
        'glow-red': '0 0 14px rgba(255, 74, 104, 0.55), 0 0 30px rgba(255, 74, 104, 0.25)',
        'glow-amber': '0 0 12px rgba(255, 181, 61, 0.45), 0 0 26px rgba(255, 181, 61, 0.15)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-6px)' },
          '40%, 80%': { transform: 'translateX(6px)' },
        },
        toastIn: {
          '0%': { opacity: '0', transform: 'translateX(16px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        sheetIn: {
          '0%': { opacity: '0', transform: 'translateY(24px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        glitch: {
          '0%, 92%, 100%': { transform: 'translate(0)', textShadow: 'none' },
          '93%': { transform: 'translate(-2px, 0)', textShadow: '2px 0 #ff4a68, -2px 0 #4de1ff' },
          '95%': { transform: 'translate(2px, 0)', textShadow: '-2px 0 #ff4a68, 2px 0 #4de1ff' },
          '97%': { transform: 'translate(-1px, 1px)', textShadow: '1px 0 #ff4a68, -1px 0 #4de1ff' },
        },
        ledPulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
        sweep: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100vh)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        stripes: {
          '0%': { backgroundPosition: '0 0' },
          '100%': { backgroundPosition: '40px 0' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 0.35s ease-out both',
        shake: 'shake 0.4s ease-in-out',
        toastIn: 'toastIn 0.25s ease-out both',
        sheetIn: 'sheetIn 0.25s ease-out both',
        glitch: 'glitch 6s infinite',
        led: 'ledPulse 1.6s ease-in-out infinite',
        sweep: 'sweep 9s linear infinite',
        float: 'float 2.5s ease-in-out infinite',
        stripes: 'stripes 1.2s linear infinite',
      },
    },
  },
  plugins: [],
};
