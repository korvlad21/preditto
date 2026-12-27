import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createInstance } from 'i18next'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'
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
const { default: ToastProvider } = await vite.ssrLoadModule('/src/components/Toast/ToastProvider.tsx')
const { default: StageGroups } = await vite.ssrLoadModule('/src/pages/PredictionsPage/StageGroups.tsx')
const { default: StageGrid } = await vite.ssrLoadModule('/src/pages/PredictionsPage/StageGrid.tsx')
const { getViewStages } = await vite.ssrLoadModule('/src/api/predictions.ts')

function renderLocalized(element, lng) {
  const i18n = createInstance()
  i18n.init({ lng, initAsync: false, resources: { ru: { translation: ru }, en: { translation: en } } })
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(ToastProvider, null, element)))
}

function render(props, lng = 'ru') {
  return renderLocalized(createElement(Card, {
    name: 'Stage A', status: 'active', matchCount: 8, predictionCount: 2, onViewMatches() {}, ...props,
  }), lng)
}

test('match navigation is only available when the stage has matches', () => {
  for (const lng of ['ru', 'en']) {
    for (const status of ['active', 'planned', 'finished', 'cancelled']) {
      const props = { status, predictionCount: 0 }
      assert.doesNotMatch(render({ ...props, matchCount: 0 }, lng), /<button/)
      assert.match(render({ ...props, matchCount: 1 }, lng), /<button/)
    }
  }
})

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

function renderGroups(statuses, lng = 'ru') {
  const stages = statuses.map((status, i) => ({
    id: 100 - i, name: `Round ${i + 1}`, status, count_matches: 8, count_predictions: 0,
  }))
  return renderLocalized(createElement(MemoryRouter, null, createElement(StageGroups, { stages })), lng)
}

test('all active stages precede the default past tab with full counts on both tabs', () => {
  const html = renderGroups([
    'finished', 'cancelled', 'active', 'active', 'active', 'active',
    'planned', 'planned', 'planned', 'planned',
  ])
  assert.match(html, /Текущие прогнозы.*Round 3.*Round 4.*Round 5.*Round 6.*role="tablist"/)
  assert.match(html, /aria-selected="true"[^>]*>Прошедшие<span>2</)
  assert.match(html, /aria-selected="false"[^>]*>Предстоящие<span>4<.*Round 2.*Round 1</)
  assert.doesNotMatch(html, /Round (7|8|9|10)<|Показать ещё/)
})

test('without past stages, upcoming previews three stages and counts the rest', () => {
  const html = renderGroups(['planned', 'planned', 'planned', 'planned'])
  assert.match(html, /aria-selected="true"[^>]*>Предстоящие<span>4<.*Round 1.*Round 2.*Round 3/)
  assert.match(html, /Показать ещё 1/)
  assert.doesNotMatch(html, /Round 4</)
})

test('without upcoming stages, history shows recent stages first and includes cancelled ones', () => {
  const html = renderGroups(['finished', 'cancelled', 'finished'], 'en')
  assert.match(html, /Past<span>3<.*Upcoming<span>0<.*Round 3.*Round 2.*Stage cancelled.*Round 1/)
  assert.doesNotMatch(html, /Current predictions|Show .* more/)
})

test('a tournament with only active stages has no empty tabs', () => {
  const html = renderGroups(['active'], 'en')
  assert.match(html, /Current predictions.*Round 1/)
  assert.doesNotMatch(html, /role="tablist"/)
})

test('view stages use the authenticated POST without a body and preserve API order', async (t) => {
  const tokens = { access_token: 'test', refresh_token: 'refresh', access_expires_at: Date.now() + 60000 }
  globalThis.window = { sessionStorage: { getItem: () => JSON.stringify(tokens) } }
  t.after(() => { delete globalThis.window })
  const stages = [
    { id: 4, name: 'First', status: 'finished', count_matches: 8, count_finished_matches: 8 },
    { id: 1, name: 'Next', status: 'active', count_matches: 3, count_finished_matches: 2 },
    { id: 3, name: 'Later', status: 'planned', count_matches: 4, count_finished_matches: 1 },
    { id: 2, name: 'Last', status: 'cancelled', count_matches: 0, count_finished_matches: 0 },
  ]
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/predictions/get_view_stages')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, 'Bearer test')
    assert.equal(options.body, undefined)
    return Response.json({ success: true, data: stages })
  })
  const data = await getViewStages()
  assert.deepEqual(data, stages)
  for (const [lng, dictionary] of [['ru', ru], ['en', en]]) {
    const html = renderLocalized(createElement(MemoryRouter, null, createElement(StageGrid, { stages: data })), lng)
    assert.match(html, /First.*100%.*Next.*67%.*Later.*25%.*Last.*0%/)
    assert.equal(html.split(dictionary.stage.viewMatches).length - 1, stages.length)
    assert.match(html, lng === 'ru' ? /Сыграно матчей:.*2 из 3.*0 из 0/ : /Matches played:.*2 of 3.*0 of 0/)
    assert.ok(html.includes(dictionary.viewStage.active))
    assert.ok(html.includes(dictionary.viewStage.finished))
    assert.ok(!html.includes(dictionary.stage.filled))
    assert.ok(!html.includes(dictionary.stage.active))
    assert.doesNotMatch(html, /role="tablist"|role="timer"|NaN|Infinity/)
  }
})
