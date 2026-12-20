import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import ru from './ru.json'
import en from './en.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof ru }
  }
}

const storageKey = 'preditto.language'
const fallback = 'ru'

export const languages = [
  { code: 'ru', name: 'Русский', translation: ru },
  { code: 'en', name: 'English', translation: en },
] satisfies { code: string; name: string; translation: typeof ru }[]

function initialLanguage() {
  try {
    const saved = localStorage.getItem(storageKey)
    return languages.find(({ code }) => code === saved)?.code ?? fallback
  } catch {
    return fallback
  }
}

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language
})

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(languages.map(({ code, translation }) => [code, { translation }])),
  lng: initialLanguage(),
  supportedLngs: languages.map(({ code }) => code),
  fallbackLng: fallback,
  initAsync: false,
  interpolation: { escapeValue: false },
})

export function selectLanguage(language: string) {
  void i18n.changeLanguage(language)
  try {
    localStorage.setItem(storageKey, language)
  } catch {
    // The active language still works when browser storage is blocked.
  }
}
