export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'] },
      colors: {
        ink: 'rgb(var(--ink) / <alpha-value>)',
        panel: 'rgb(var(--panel) / <alpha-value>)',
        bulb: 'rgb(var(--bulb) / <alpha-value>)',
        curtain: 'rgb(var(--curtain) / <alpha-value>)',
        onbulb: 'rgb(var(--on-bulb) / <alpha-value>)',
      },
    },
  },
}