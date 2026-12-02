import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

// Soft blush paper by day, warm plum-tinted dark by night, sage accents.
const { theme, problems } = makeColors({
  label: 'Calm blush',
  roles: { accent: '#5f8a76', danger: '#b3392f', success: '#4e7d3a', warning: '#a86f14', pro: '#8a5a83' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#f6e9e6',
        'surface-1': '#faf0ee',
        'surface-2': '#fdf7f5',
        'text-primary': '#33262a',
        'text-secondary': '#5a4a4e',
        'text-muted': '#6f5d62',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#1f181b',
        'surface-1': '#281f23',
        'surface-2': '#31262b',
        'surface-3': '#3a2d33',
        'text-primary': '#f5e8e6',
        'text-secondary': '#d6c5c3',
        'text-muted': '#b3a2a1',
      },
    },
  },
})

const LOOK: ThemeSetArgs = { colors: theme }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const set = await $.theme.set(LOOK)

    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }

    return next(e)
  })
}
