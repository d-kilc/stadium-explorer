import { useCallback, useEffect, useState } from 'react'
import type { League } from './venues'

export type Theme = 'light' | 'dark'

/** Every colour in the app. The page reads them as CSS variables and the map reads them directly. */
const COLORS = {
  light: {
    sea: '#dfe4f2', land: '#ffffff', panel: '#ffffff', ink: '#15142e', muted: '#5d5c7a', accent: '#3a36c9',
    'on-accent': '#ffffff', tint: '#eeeffa', line: '#dfe4f2', country: '#bcc4de', road: '#e9ecf6', building: '#f2f4fa',
    park: '#eef6f1', shadow: '21 20 46', scheme: 'light',
  },
  dark: {
    sea: '#12132c', land: '#1c1e40', panel: '#24264d', ink: '#edeefb', muted: '#aeb0d6', accent: '#b3b1ff',
    'on-accent': '#15142e', tint: '#31346a', line: '#363966', country: '#474c84', road: '#2f3260', building: '#262950',
    park: '#1d2745', shadow: '4 4 16', scheme: 'dark',
  },
} satisfies Record<Theme, Record<string, string>>

export const LEAGUE_COLORS: Record<Theme, Record<League, string>> = {
  light: {
    NFL: '#1b86ee', MLB: '#b01030', NBA: '#ee6c10', NHL: '#3fc4d8', MLS: '#259a57', WNBA: '#ee62ae', NWSL: '#edc21a',
  },
  dark: {
    NFL: '#3b94fb', MLB: '#e8405a', NBA: '#ff8a3a', NHL: '#6fdcee', MLS: '#58d690', WNBA: '#ff9ad0', NWSL: '#ffe169',
  },
}

export const colorsOf = (theme: Theme) => COLORS[theme]

const KEY = 'theme'
const night = window.matchMedia('(prefers-color-scheme: dark)')

function stored(): Theme | null {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

export const initialTheme = (): Theme => stored() ?? (night.matches ? 'dark' : 'light')

export function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.style.colorScheme = theme
  for (const [name, value] of Object.entries(COLORS[theme])) root.style.setProperty(`--${name}`, value)
  for (const [league, value] of Object.entries(LEAGUE_COLORS[theme])) root.style.setProperty(`--${league}`, value)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLORS[theme].sea)
}

/** Follows the system until the visitor picks a side. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState(initialTheme)
  useEffect(() => applyTheme(theme), [theme])
  useEffect(() => {
    const follow = () => stored() ?? setTheme(night.matches ? 'dark' : 'light')
    night.addEventListener('change', follow)
    return () => night.removeEventListener('change', follow)
  }, [])
  const toggle = useCallback(() => {
    setTheme((now) => {
      const next = now === 'light' ? 'dark' : 'light'
      try {
        localStorage.setItem(KEY, next)
      } catch {
        // Private browsing can refuse storage. The switch still works for this visit.
      }
      return next
    })
  }, [])
  return [theme, toggle]
}
