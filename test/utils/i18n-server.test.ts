import { describe, it, expect, vi } from 'vitest'

vi.mock('@@/i18n/locales/pl.json', () => ({
  default: {
    nav: { dashboard: 'Strona główna' },
    theme: { light: 'Jasny', dark: 'Ciemny' }
  }
}))
vi.mock('@@/i18n/locales/en.json', () => ({
  default: {
    nav: { dashboard: 'Home' },
    theme: { light: 'Light Mode', dark: 'Dark Mode' }
  }
}))
vi.mock('@@/i18n/locales/de.json', () => ({
  default: {
    nav: { dashboard: 'Home' },
    theme: { light: 'Heller Modus', dark: 'Dunkler Modus' }
  }
}))
vi.mock('@@/i18n/locales/fr.json', () => ({
  default: {
    nav: { dashboard: 'Accueil' },
    theme: { light: 'Mode clair', dark: 'Mode sombre' }
  }
}))
vi.mock('@@/i18n/locales/es.json', () => ({
  default: {
    nav: { dashboard: 'Inicio' },
    theme: { light: 'Modo claro', dark: 'Modo oscuro' }
  }
}))
vi.mock('@@/i18n/locales/pt-BR.json', () => ({
  default: {
    nav: { dashboard: 'Início' },
    theme: { light: 'Modo Claro', dark: 'Modo Escuro' }
  }
}))

import { createT, DISCORD_LOCALE_OPTIONS } from '#server/utils/i18n-server'
import type { I18nKey } from '#shared/i18n-keys'

describe('i18n-server', () => {
  it('resolves known key for English locale', () => {
    const t = createT('en')
    expect(t('nav.dashboard')).toBe('Home')
  })

  it('resolves known key for Polish locale', () => {
    const t = createT('pl')
    expect(t('nav.dashboard')).toBe('Strona główna')
  })

  it('resolves French locale', () => {
    const t = createT('fr')
    expect(t('nav.dashboard')).toBe('Accueil')
  })

  it('resolves pt-BR locale', () => {
    const t = createT('pt-BR')
    expect(t('nav.dashboard')).toBe('Início')
  })

  it('returns key when key does not exist (runtime fallback)', () => {
    const t = createT('en')
    expect(t('nonexistent.key' as I18nKey)).toBe('nonexistent.key')
  })

  it('navigates nested objects correctly', () => {
    const t = createT('en')
    expect(t('theme.light')).toBe('Light Mode')
  })

  it('DISCORD_LOCALE_OPTIONS has correct locales', () => {
    expect(DISCORD_LOCALE_OPTIONS).toEqual(['pl', 'en', 'de', 'fr', 'es', 'pt-BR'])
  })
})
