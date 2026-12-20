import { useTranslation } from 'react-i18next'
import { languages, selectLanguage } from '../../i18n/index.ts'
import { ChevronDownIcon, GlobeIcon } from '../Icons/Icons.tsx'
import './LanguageSwitcher.css'

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  return (
    <label className="language-switcher">
      <GlobeIcon />
      <span aria-hidden="true">{i18n.language.toUpperCase()}</span>
      <ChevronDownIcon className="language-switcher__chevron" />
      <select
        aria-label={t('common.language')}
        value={i18n.language}
        onChange={(event) => selectLanguage(event.target.value)}
      >
        {languages.map(({ code, name }) => (
          <option key={code} value={code} lang={code}>{name}</option>
        ))}
      </select>
    </label>
  )
}
