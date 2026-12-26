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

const vite = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const path = '/src/components/PredictionMatchList/'
const { default: List } = await vite.ssrLoadModule(path + 'PredictionMatchList.tsx')
const { predictionWindow, secondsRemaining } = await vite.ssrLoadModule(path + 'predictionWindow.ts')
const { formatMatchTime } = await vite.ssrLoadModule('/src/i18n/format.ts')

const stage = { status: 'active', predictions_open_at: '2026-09-01T16:00:00+04:00' }
const match = {
  id: 3, status: 'scheduled', scheduled_start_at: '2026-09-03T19:00:00Z',
  prediction_lock_at: '2026-09-03T18:15:00+03:00', home_score: null, away_score: null,
}
const fixture = {
  home_team: { id: 1, name: 'Team A', logo_url: null },
  away_team: { id: 2, name: 'Team B', logo_url: '/b.svg' },
  match, prediction: null,
}
const saved = { home_score: 0, away_score: 0, result_type: null, awarded_points: null }
const finished = { ...match, status: 'finished', home_score: 2, away_score: 1 }

function render(matches, lng = 'ru', mode = 'edit') {
  const i18n = createInstance()
  i18n.init({ lng, initAsync: false, resources: { ru: { translation: ru }, en: { translation: en } } })
  const props = mode === 'edit' ? { mode, matches, stage } : { mode, matches }
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(List, props)))
}

test('the deadline is exclusive and independent of kickoff and UTC offset', () => {
  const window = predictionWindow(stage, match)
  const start = Date.parse('2026-09-01T12:00:00Z')
  const end = Date.parse('2026-09-03T15:15:00Z')
  assert.equal(secondsRemaining(window, start - 1), 0)
  assert.equal(secondsRemaining(window, start), (end - start) / 1000)
  assert.equal(secondsRemaining(window, end - 1), 1)
  assert.equal(secondsRemaining(window, end), 0)
  assert.equal(secondsRemaining(window, end + 5000), 0)
  for (const language of ['ru', 'en']) {
    const date = new Date(2026, 8, 3, 0, 7)
    assert.equal(formatMatchTime(date.toISOString(), language), '03.09.2026 00:07')
  }
})

test('inactive stages, unavailable matches and missing or invalid dates stay closed', () => {
  for (const status of ['finished', 'planned', 'cancelled']) {
    assert.equal(predictionWindow({ ...stage, status }, match), null)
  }
  for (const status of ['live', 'finished', 'postponed', 'cancelled']) {
    assert.equal(predictionWindow(stage, { ...match, status }), null)
  }
  for (const predictions_open_at of [null, 'invalid', match.prediction_lock_at]) {
    assert.equal(predictionWindow({ ...stage, predictions_open_at }, match), null)
  }
  assert.equal(predictionWindow(stage, { ...match, prediction_lock_at: 'invalid' }), null)
})

test('unsaved and saved zero scores remain distinct, with one bulk action and timers only while open', (t) => {
  t.mock.method(Date, 'now', () => Date.parse('2026-09-01T12:00:00Z'))
  const rows = [
    fixture,
    { ...fixture, match: { ...match, id: 4 }, prediction: saved },
    { ...fixture, match: { ...match, id: 5, status: 'live' } },
  ]
  const html = render(rows)
  assert.match(html, /Нет прогноза.*Прогноз сохранён.*Приём прогнозов закрыт/)
  assert.equal(html.match(/value="0"/g).length, 6)
  assert.equal(html.match(/2 дня 03:15:00/g).length, 2)
  assert.equal(html.match(/Сохранить все прогнозы/g).length, 1)
  assert.match(render(rows, 'en'), /2 days 03:15:00/)
  const closed = render([rows[2]])
  assert.doesNotMatch(closed, /role="timer"/)
  for (const control of closed.match(/<(?:button|input)\b[^>]*>/g)) assert.match(control, /disabled/)
})

test('finished matches show the result and independently nullable points without controls', () => {
  for (const [result_type, awarded_points, label] of [
    ['exact_score', 3, 'Точный счёт'],
    ['outcome', 1, 'Угаданный исход'],
    ['missed', 0, 'Прогноз не угадан'],
    [null, null, 'Ожидает расчёта'],
  ]) {
    const prediction = { ...saved, result_type, awarded_points }
    const html = render([{ ...fixture, match: finished, prediction }])
    assert.match(html, /Счёт матча.*2 : 1.*Прогноз.*0 : 0/)
    assert.ok(html.includes(label))
    assert.doesNotMatch(html, /<input|<button|role="timer"/)
    if (awarded_points === 0) assert.match(html, /0 очков/)
    if (awarded_points === null) assert.match(html, /Начислено.*—/)
  }
  const missing = render([{ ...fixture, match: finished }])
  assert.match(missing, /2 : 1.*Нет прогноза/)
  assert.doesNotMatch(missing, /Начислено|0 : 0/)
})

test('readonly lists show saved scores and results with no controls, timers or invented zero scores', (t) => {
  t.mock.method(Date, 'now', () => Date.parse('2026-09-01T12:00:00Z'))
  const prediction = { ...saved, home_score: 3, away_score: 1 }
  const html = render([
    fixture,
    { ...fixture, match: { ...match, id: 6 }, prediction },
    { ...fixture, match: { ...finished, id: 7 }, prediction: { ...prediction, result_type: 'outcome', awarded_points: 1 } },
  ], 'en', 'readonly')
  assert.match(html, /No prediction.*3 : 1.*2 : 1.*3 : 1.*1 point.*Correct outcome/)
  assert.doesNotMatch(html, /<input|<button|role="timer"|0 : 0/)
})
