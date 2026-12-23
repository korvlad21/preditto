import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createInstance } from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { createServer } from 'vite'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }

// Use Vite's TSX loader without starting HTTP, WebSocket or file watchers.
const vite = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { default: Card } = await vite.ssrLoadModule('/src/components/TournamentStageCard/TournamentStageCard.tsx')

function render(props, lng = 'ru') {
  const i18n = createInstance()
  i18n.init({ lng, initAsync: false, resources: { ru: { translation: ru }, en: { translation: en } } })
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(Card, {
    name: 'Stage A', status: 'active', matchCount: 8, predictionCount: 2, onViewMatches() {}, ...props,
  })))
}

test('progress rounds to a whole percent and treats an empty stage as zero', () => {
  for (const [matchCount, predictionCount, text, percent] of [
    [8, 2, '2 из 8', 25],
    [3, 2, '2 из 3', 67],
    [8, 8, '8 из 8', 100],
    [0, 1, '0 из 0', 0],
  ]) {
    const html = render({ matchCount, predictionCount })
    assert.ok(html.includes(text))
    assert.ok(html.includes(`aria-valuenow="${percent}"`))
    assert.ok(html.includes(`>${percent}%<`))
  }
})

test('match counts use the active locale and the stage name stays unchanged', () => {
  for (const [matchCount, label] of [[1, 'матч'], [4, 'матча'], [11, 'матчей'], [21, 'матч']]) {
    const html = render({ matchCount, predictionCount: 0 })
    assert.ok(html.includes(`>${matchCount} ${label}<`))
    assert.ok(html.includes('Stage A'))
  }
  assert.match(render({ matchCount: 1, predictionCount: 0 }, 'en'), />1 match</)
  assert.match(render({}, 'en'), />8 matches</)
})

test('only planned stages with a future opening time show a countdown', (t) => {
  const now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const predictionsOpenAt = new Date(now + 211338000).toISOString()
  const planned = { status: 'planned', predictionsOpenAt }
  assert.match(render(planned), /2 дня 10:42:18/)
  assert.match(render(planned, 'en'), /2 days 10:42:18/)
  for (const status of ['active', 'finished', 'cancelled']) {
    const html = render({ status, predictionsOpenAt })
    assert.doesNotMatch(html, /role="timer"/)
    assert.match(html, /Перейти к матчам/)
  }
  for (const date of [null, new Date(now).toISOString(), 'invalid']) {
    assert.doesNotMatch(render({ status: 'planned', predictionsOpenAt: date }), /role="timer"/)
  }
})
