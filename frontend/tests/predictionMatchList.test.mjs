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

const vite = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const path = '/src/components/PredictionMatchList/'
const { default: List } = await vite.ssrLoadModule(path + 'PredictionMatchList.tsx')
const { default: FinishedMatchGrid } = await vite.ssrLoadModule('/src/pages/PredictionStagePage/FinishedMatchGrid.tsx')
const { MatchOverview } = await vite.ssrLoadModule('/src/pages/PredictionMatchPage/PredictionMatchPage.tsx')
const { default: MatchStatistics } = await vite.ssrLoadModule('/src/pages/PredictionMatchPage/MatchStatistics.tsx')
const { playerRows, nextSort } = await vite.ssrLoadModule('/src/pages/PredictionMatchPage/playerRows.ts')
const { CurrentUserContext } = await vite.ssrLoadModule('/src/auth/currentUser.ts')
const { predictionWindow, secondsRemaining } = await vite.ssrLoadModule(path + 'predictionWindow.ts')
const { mergePredictions, savedScore, submissions } = await vite.ssrLoadModule(path + 'predictionEditor.ts')
const { getViewStage, getFinishedMatches, getFinishedMatch, getMatchPredictions, savePrediction, savePredictions } =
  await vite.ssrLoadModule('/src/api/predictions.ts')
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

function renderLocalized(element, lng) {
  const i18n = createInstance()
  i18n.init({ lng, initAsync: false, resources: { ru: { translation: ru }, en: { translation: en } } })
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, element))
}

function render(matches, lng = 'ru', mode = 'edit') {
  const editor = { busy: null, onChange() {}, onSave() {} }
  const props = mode === 'edit' ? { mode, matches, stage, editor } : { mode, matches }
  return renderLocalized(createElement(List, props), lng)
}

test('finished cards preserve API order, distinguish missing scores from zero and handle missing logos', () => {
  const teams = { home_team: fixture.home_team, away_team: fixture.away_team }
  const rows = [
    { ...teams, match: { ...finished, id: 9, home_score: 0, away_score: 0 } },
    { ...teams, match: { ...finished, home_score: null } },
  ]
  for (const [lng, dictionary] of [['ru', ru], ['en', en]]) {
    const grid = (matches) => renderLocalized(createElement(MemoryRouter, null, createElement(FinishedMatchGrid, { matches })), lng)
    const html = grid(rows)
    assert.match(html.replace(/<[^>]+>/g, ''), /Team A.*0 : 0.*Team B.*Team A.*— : 1.*Team B/)
    assert.match(html, /team-logo--fallback.*TA.*src="\/b.svg"/)
    assert.ok(html.includes(formatMatchTime(match.scheduled_start_at, lng, ' · ')))
    assert.equal(html.split(dictionary.viewStage.viewPredictions).length - 1, rows.length)
    assert.match(html, /href="\/prediction\/view\/match\/9".*href="\/prediction\/view\/match\/3"/)
    assert.doesNotMatch(html, /<input|role="timer"/)
    assert.ok(grid([]).includes(dictionary.viewStage.empty))
  }
})

const players = [
  { ...saved, participant_id: 11, username: 'Vlad', is_current_user: true, home_score: 10, awarded_points: 3 },
  { ...saved, participant_id: 12, username: 'alex', is_current_user: false, home_score: 2, away_score: 2, awarded_points: 0 },
  { ...saved, participant_id: 13, username: 'Mike', is_current_user: false, home_score: 2, away_score: 1 },
]

test('filtering and sorting use numeric score pairs and keep pending points last without changing the source', () => {
  const points = { column: 'points', direction: 'descending' }
  const names = (sort, query = '') => playerRows(players, query, sort, 'en').map((row) => row.username)
  const byName = nextSort(points, 'player')
  const byScore = nextSort(points, 'prediction')
  assert.deepEqual(names(byName), ['alex', 'Mike', 'Vlad'])
  assert.deepEqual(names(nextSort(byName, 'player')), ['Vlad', 'Mike', 'alex'])
  assert.deepEqual(names(byScore), ['Mike', 'alex', 'Vlad'])
  assert.deepEqual(names(nextSort(byScore, 'prediction')), ['Vlad', 'alex', 'Mike'])
  assert.deepEqual(names(nextSort(points, 'points')), ['alex', 'Vlad', 'Mike'])
  assert.deepEqual(names(points), ['Vlad', 'alex', 'Mike'])
  assert.deepEqual(names(byName, ' LA '), ['Vlad'])
  assert.deepEqual(names(byName, 'nobody'), [])
  assert.deepEqual(players.map((row) => row.participant_id), [11, 12, 13])
})

test('match overview shows the stage, viewer, nullable points and full-match percentages in both languages', () => {
  const item = { ...fixture, match: finished, stage: { id: 42, name: 'Stage A' } }
  const value = { state: { status: 'ready', user: { avatarUrl: '/me.jpg' } } }
  for (const [lng, dictionary] of [['ru', ru], ['en', en]]) {
    const renderOverview = (predictions, statistics) => renderLocalized(createElement(MemoryRouter, null,
      createElement(CurrentUserContext.Provider, { value },
        createElement(MatchOverview, { fixture: item, data: { predictions, statistics } }))), lng)
    const html = renderOverview(players, {
      count_predictions: 3, home_win: 2, draw: 1, away_win: 0, exact_score: 1, outcome: 0, missed: 1,
    })
    assert.match(html, /href="\/prediction\/view\/stage\/42"/)
    assert.ok(html.includes(dictionary.viewMatch.title))
    assert.ok(html.includes(dictionary.viewMatch.finished))
    assert.ok(html.includes(dictionary.viewMatch.search))
    assert.match(html, /aria-sort="descending".*src="\/me.jpg".*Vlad.*alex.*>0<.*Mike.*—/)
    assert.match(html, /67%.*33%.*0%/)
    assert.ok(html.includes(dictionary.viewMatch.accuracy))
    assert.match(html, /50%.*0%.*50%/)
    assert.ok(html.includes(lng === 'ru' ? '2 из 3' : '2 of 3'))
    const empty = renderOverview([], {
      count_predictions: 0, home_win: 0, draw: 0, away_win: 0, exact_score: 0, outcome: 0, missed: 0,
    })
    assert.ok(empty.includes(dictionary.viewMatch.empty))
    assert.equal(empty.match(/0%/g).length, 6)
    assert.doesNotMatch(empty, /NaN|Infinity|<table|<input/)
  }
})

test('both charts show localized outcomes and accuracy with counts and compact percentages', () => {
  const statistics = {
    count_predictions: 10, home_win: 5, draw: 2, away_win: 3, exact_score: 2, outcome: 3, missed: 5,
  }
  for (const [lng, dictionary] of [['ru', ru], ['en', en]]) {
    const html = renderLocalized(createElement(MatchStatistics, { fixture, statistics }), lng)
    const counts = [5, 2, 3, 2, 3, 5]
    const bars = [...html.matchAll(/<progress value="(\d+)" max="10"/g)]
    assert.deepEqual(bars.map(match => Number(match[1])), [5, 2, 3])
    assert.deepEqual(html.match(/flex-grow:\d+/g), counts.slice(3).map(count => `flex-grow:${count}`))
    const win = team => dictionary.viewMatch.win.replace('{{team}}', team.name)
    const labels = [
      win(fixture.home_team), dictionary.viewMatch.draw, win(fixture.away_team),
      dictionary.predictionStage.exact_score, dictionary.viewMatch.outcomeOnly, dictionary.viewMatch.missed,
    ]
    const rows = [...html.matchAll(/<li\b.*?<\/li>/g)].map(([row]) => row.replace(/<[^>]+>/g, ' ').trim().replace(/ +/g, ' '))
    assert.deepEqual(rows, counts.map((count, i) => {
      const percent = `${count * 10}%`
      return `${labels[i]} ${dictionary.tournaments.participants} ${count} ${percent}`
    }))
    assert.doesNotMatch(html, /<p>/)
  }
})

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
  assert.match(html, /Не сохранён.*Прогноз сохранён.*Приём прогнозов закрыт/)
  assert.match(html, /Прогнозы 0:0 тоже сохранятся/)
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

const now = Date.parse('2026-09-02T00:00:00Z')
const zero = { home_score: 0, away_score: 0 }
const changed = { home_score: 2, away_score: 1 }
const row = (id, props = {}) => ({ ...fixture, match: { ...match, id }, ...props })

test('single and bulk submissions include untouched zeros, skip unchanged and closed rows and recheck time', () => {
  const matches = [
    row(3), row(4, { prediction: saved }), row(5, { prediction: saved, draft: changed }),
    row(6, { prediction: saved, draft: zero }), row(7, { prediction: { ...saved, awarded_points: 0 }, draft: changed }),
    row(8, { error: 'PREDICTION_LOCKED' }), row(9, { error: 'MATCH_NOT_FOUND' }),
    row(10, { error: 'PREDICTIONS_NOT_OPEN' }), row(11, { error: 'PREDICTION_ALREADY_CALCULATED' }),
    { ...fixture, match: { ...finished, id: 12 } },
  ]
  const one = { match_id: 3, ...zero }
  assert.deepEqual(submissions(stage, matches, 3, now), [one])
  assert.deepEqual(submissions(stage, matches, 4, now), [])
  assert.deepEqual(submissions(stage, matches, undefined, now), [one, { match_id: 5, ...changed }])
  assert.deepEqual(submissions(stage, matches, 3, Date.parse(match.prediction_lock_at)), [])
})

test('a partial save merges reordered rows by ID, keeps drafts and retries only eligible failures', () => {
  const matches = [row(3), row(4, { draft: changed }), row(5), row(6, { draft: changed })]
  const sent = submissions(stage, matches.slice(0, 3), undefined, now)
  const failures = [{ match_id: 4, error: 'INTERNAL_ERROR' }, { match_id: 5, error: 'PREDICTION_LOCKED' }]
  const refreshed = [row(6), row(5), row(4), row(3, { prediction: saved })]
  const merged = mergePredictions(matches, sent, failures, refreshed)
  assert.deepEqual(merged[0].draft, changed)
  assert.equal(merged[1].error, 'PREDICTION_LOCKED')
  assert.deepEqual(merged[2].draft, changed)
  assert.equal(merged[2].error, 'INTERNAL_ERROR')
  assert.equal(merged[3].draft, undefined)
  assert.equal(merged.filter(savedScore).length, 1)
  assert.deepEqual(submissions(stage, merged, undefined, now), [
    { match_id: 6, ...changed }, { match_id: 4, ...changed },
  ])
})

test('failed refresh preserves acknowledged scores without double counting or retrying writes', () => {
  const matches = [row(3), row(4, { prediction: saved, draft: changed }), row(5, { draft: changed })]
  const sent = submissions(stage, matches, undefined, now)
  const merged = mergePredictions(matches, sent, [{ match_id: 5, error: 'INTERNAL_ERROR' }])
  assert.equal(merged.filter(savedScore).length, 2)
  assert.deepEqual(savedScore(merged[1]), changed)
  assert.deepEqual(submissions(stage, merged, undefined, now), [{ match_id: 5, ...changed }])
  const latest = [row(3, { prediction: saved }), row(4, { prediction: { ...saved, ...changed } }), row(5)]
  const afterRead = mergePredictions(merged, [], [], latest)
  assert.equal(afterRead[0].confirmed, undefined)
  assert.deepEqual(afterRead[2].draft, changed)
})

function mockSession(t) {
  const tokens = { access_token: 'test', refresh_token: 'test', access_expires_at: Date.now() + 60000 }
  globalThis.window = { sessionStorage: { getItem: () => JSON.stringify(tokens) } }
  t.after(() => { delete globalThis.window })
}

test('stage and finished match reads post only the stage ID with authorization', async (t) => {
  mockSession(t)
  const responses = {
    '/api/predictions/get_view_stage': { id: 6, count_matches: 18, count_finished_matches: 0 },
    '/api/predictions/get_finished_matches': [],
  }
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, 'Bearer test')
    assert.deepEqual(JSON.parse(options.body), { id: 6 })
    return Response.json({ success: true, data: responses[path] })
  })
  assert.deepEqual(await getViewStage(6), responses['/api/predictions/get_view_stage'])
  assert.deepEqual(await getFinishedMatches(6), [])
})

test('match details and participant predictions post only the match ID with authorization', async (t) => {
  mockSession(t)
  const requests = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    requests.push([path, options.method, options.headers.Authorization, JSON.parse(options.body)])
    return Response.json({ success: true, data: {} })
  })
  await Promise.all([getFinishedMatch(42), getMatchPredictions(42)])
  assert.deepEqual(requests, [
    ['/api/predictions/get_finished_match', 'POST', 'Bearer test', { id: 42 }],
    ['/api/predictions/get_match_predictions', 'POST', 'Bearer test', { id: 42 }],
  ])
})

test('authorized save requests use the Swagger bodies and reject ambiguous batch failures', async (t) => {
  mockSession(t)
  const requests = []
  let response
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    requests.push([options.method, path, options.headers.Authorization, JSON.parse(options.body)])
    return response
  })
  const one = { match_id: 3, ...zero }
  const two = { match_id: 4, ...changed }
  response = Response.json({ success: true })
  await savePrediction(one)
  response = Response.json({ success: true })
  assert.deepEqual(await savePredictions([one, two]), [])
  assert.deepEqual(requests, [
    ['POST', '/api/predictions/save_prediction', 'Bearer test', one],
    ['POST', '/api/predictions/save_predictions', 'Bearer test', { predictions: { 3: one, 4: two } }],
  ])
  const failure = { match_id: 4, error: 'PREDICTION_LOCKED' }
  const rejected = (details) => Response.json(
    { success: false, error: 'PREDICTIONS_BATCH_REJECTED', details }, { status: 422 },
  )
  response = rejected([failure])
  assert.deepEqual(await savePredictions([one, two]), [failure])
  for (const details of [undefined, [], [null], [failure, failure], [{ ...failure, match_id: 99 }]]) {
    response = rejected(details)
    await assert.rejects(savePredictions([one, two]), { status: 422, code: 'PREDICTIONS_BATCH_REJECTED' })
  }
  response = Response.json({ success: false, error: 'INVALID_REQUEST' }, { status: 400 })
  await assert.rejects(savePredictions([one, two]), { status: 400, code: 'INVALID_REQUEST' })
  response = Response.json({ success: false, error: failure.error }, { status: 409 })
  await assert.rejects(savePrediction(two), { status: 409, code: failure.error })
})
