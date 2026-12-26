# Frontend localization

Reviewed 2026-12-26 against source and dictionary tests.

## Purpose and ownership

Owns language selection, UI translation and locale-aware formatting. [LanguageSwitcher](../../frontend/src/components/LanguageSwitcher/LanguageSwitcher.tsx) appears in [AppHeader](../../frontend/src/components/AppHeader/AppHeader.tsx) and [AuthLayout](../../frontend/src/App.tsx). Russian is the default. The browser preference is independent of login and logout.

## Business rules

Reuse keys for visible and accessible text, validation, notifications and API errors. Translate at render time so changing language preserves form state and updates open [toasts](../frontend.md#shared-ui-and-notifications). Map technical codes to localized labels. Preserve names and other API content. Language changes leave requests, stored data and backend mail templates untouched.

## Source map

- [Initialization](../../frontend/src/i18n/index.ts) sets the document language and persists `preditto.language` when storage is available. Register each language with its code, native name and dictionary alongside [Russian](../../frontend/src/i18n/ru.json) and [English](../../frontend/src/i18n/en.json). Russian defines the TypeScript key shape.
- Use the active locale for dates, numbers and currency. [Formatting helpers](../../frontend/src/i18n/format.ts) keep the match time layout consistent in the viewer's time zone.

## Verification

From `frontend/` run [`node --test tests/localization.test.mjs`](../../frontend/tests/localization.test.mjs) for nonempty strings, matching keys, variables and component tags. Check both languages on affected screens. Switch with a partially completed form and visible error, check narrow and wide layouts and reload to verify persistence.
