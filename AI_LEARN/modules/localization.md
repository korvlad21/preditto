# Frontend localization

## Purpose and behavior

[LanguageSwitcher](../../frontend/src/components/LanguageSwitcher/LanguageSwitcher.tsx) is available in the [app header](../../frontend/src/components/AppHeader/AppHeader.tsx) and the [auth layout](../../frontend/src/App.tsx). The dropdown shows each language code and native name, marks the current selection and changes the interface language in place. Russian is the default. The preference is browser-local and independent of login, logout and account settings. If storage is unavailable the selection lasts until reload.

## Dependencies and boundaries

[Initialization](../../frontend/src/i18n/index.ts) registers bundled i18next dictionaries and connects react-i18next before the first render. Forms store message keys for validation and server errors so visible messages follow the selected language. [Formatting helpers](../../frontend/src/i18n/format.ts) use the selected locale. Technical status codes map to UI labels. Team, country, tournament and user content comes directly from the API. Language selection does not change requests, database values or backend email templates.

[ToastProvider](../../frontend/src/components/Toast/ToastProvider.tsx) translates queued messages and their accessibility labels at render time. Pass dictionary keys and interpolation values to [useToast](../../frontend/src/components/Toast/useToast.ts) so open messages follow language changes across routes.

## Verification

See the [frontend guide](../../frontend/README.md#localization) for adding languages and checking dictionaries. In the browser, switch with a partially filled form and visible error, reload to check persistence, and verify the header and data labels at narrow and wide widths.
