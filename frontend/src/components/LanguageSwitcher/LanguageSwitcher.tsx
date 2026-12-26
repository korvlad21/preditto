import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { languages, selectLanguage } from '../../i18n/index.ts'
import { CheckIcon, ChevronDownIcon, GlobeIcon } from '../Icons/Icons.tsx'
import './LanguageSwitcher.css'

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const menuId = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const [focusIndex, setFocusIndex] = useState<number | null>(null)
  const open = focusIndex !== null
  const selected = languages.findIndex(({ code }) => code === i18n.language)

  useEffect(() => {
    if (focusIndex !== null) items.current[focusIndex]?.focus()
  }, [focusIndex])

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setFocusIndex(null)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function closeMenu() {
    setFocusIndex(null)
    trigger.current?.focus()
  }

  function handleKeyDown(event: KeyboardEvent) {
    const last = languages.length - 1
    if (event.key === 'ArrowDown') {
      setFocusIndex(focusIndex === null || focusIndex === last ? 0 : focusIndex + 1)
    } else if (event.key === 'ArrowUp') {
      setFocusIndex(focusIndex === null || focusIndex === 0 ? last : focusIndex - 1)
    } else if (open && event.key === 'Escape') {
      closeMenu()
    } else {
      return
    }
    event.preventDefault()
  }

  return (
    <div
      className="language-switcher"
      ref={root}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setFocusIndex(null)
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="language-switcher__button"
        aria-label={`${t('common.language')}, ${languages[selected].name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        onClick={() => setFocusIndex(open ? null : selected)}
      >
        <GlobeIcon />
        {i18n.language.toUpperCase()}
        <ChevronDownIcon className="language-switcher__chevron" />
      </button>
      {open && (
        <div id={menuId} className="language-switcher__menu ui-panel" role="menu" aria-label={t('common.language')}>
          {languages.map(({ code, name }, index) => (
            <button
              key={code}
              ref={(item) => { items.current[index] = item }}
              type="button"
              role="menuitemradio"
              aria-checked={index === selected}
              tabIndex={-1}
              lang={code}
              onClick={() => {
                selectLanguage(code)
                closeMenu()
              }}
            >
              {code.toUpperCase()} - {name}
              {index === selected && <CheckIcon />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
