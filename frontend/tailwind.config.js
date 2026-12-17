/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: 'var(--cs-canvas)',
        surface: 'rgb(var(--cs-surface-rgb) / <alpha-value>)',
        'surface-alt': 'rgb(var(--cs-surface-alt-rgb) / <alpha-value>)',
        'surface-raised': 'var(--cs-surface-raised)',
        stroke: 'var(--cs-stroke)',
        'stroke-soft': 'var(--cs-stroke-soft)',
        ink: 'var(--cs-ink)',
        muted: 'var(--cs-muted)',
        faint: 'var(--cs-faint)',
        mint: 'var(--cs-primary)',
        'mint-dim': 'rgb(var(--cs-primary-dim-rgb) / <alpha-value>)',
        amber: 'var(--cs-amber)',
        'amber-dim': 'rgb(var(--cs-amber-dim-rgb) / <alpha-value>)',
        coral: 'var(--cs-coral)',
        'coral-dim': 'rgb(var(--cs-coral-dim-rgb) / <alpha-value>)',
        violet: 'var(--cs-violet)',
        'violet-dim': 'var(--cs-violet-dim)',
      },
      boxShadow: {
        panel: 'var(--cs-shadow)',
        soft: 'var(--cs-shadow-soft)',
      },
    },
  },
  plugins: [],
}
