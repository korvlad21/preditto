package test

import (
	"context"
	"database/sql"
	"os"
	"testing"

	"preditto/seeds/development"
)

func TestLeaguePredictionsPostgres(t *testing.T) {
	db := seedPostgres(t)
	ctx := context.Background()
	run := func() {
		t.Helper()
		if err := development.Run(ctx, db); err != nil {
			t.Fatal(err)
		}
	}
	run()

	fixture, err := os.ReadFile("../development/champions_league_2026_27_predictions.json")
	if err != nil {
		t.Fatal(err)
	}
	// Cross all participants with all matches in the declared stages, including
	// missing fixture entries. A full join also detects predictions outside them.
	var pairs, invalid int
	err = db.QueryRow(`
		WITH inputs AS (
			SELECT f.stage, f.home, f.away, p.*
			FROM jsonb_to_recordset($1::jsonb) AS f(stage text, home text, away text, predictions jsonb)
			CROSS JOIN LATERAL jsonb_to_recordset(f.predictions) AS p(username text, home_score int, away_score int)
		), expected AS (
			SELECT tp.id AS participant_id, m.id AS match_id, i.home_score, i.away_score
			FROM tournaments t JOIN tournament_participants tp ON tp.tournament_id = t.id AND tp.status = 'active'
			JOIN users u ON u.id = tp.user_id
			JOIN tournament_stages s ON s.tournament_id = t.id
			JOIN matches m ON m.stage_id = s.id
			JOIN teams h ON h.id = m.home_team_id JOIN teams a ON a.id = m.away_team_id
			LEFT JOIN inputs i ON (i.stage, i.home, i.away, i.username) = (s.code, h.slug, a.slug, u.username)
			WHERE t.slug = 'uefa-champions-league-2026-2027'
				AND (s.sequence_no BETWEEN 1 AND 7 OR s.code IN (SELECT stage FROM inputs))
		)
		SELECT count(*), count(*) FILTER (WHERE p.id IS NULL OR e.participant_id IS NULL OR
			(e.home_score, e.away_score) IS DISTINCT FROM (p.home_score, p.away_score))
		FROM expected e FULL JOIN predictions p USING (participant_id, match_id)
	`, string(fixture)).Scan(&pairs, &invalid)
	if err != nil || pairs < 9*7*18 || invalid != 0 {
		t.Fatalf("prediction pairs = %d, missing/extra/incorrect = %d: %v", pairs, invalid, err)
	}

	checkScoring := func() {
		t.Helper()
		var invalid int
		err := db.QueryRow(`
			WITH expected AS (
				SELECT p.*, CASE WHEN m.status = 'finished' THEN CASE
					WHEN p.home_score = m.home_score AND p.away_score = m.away_score THEN 3
					WHEN (p.home_score > p.away_score AND m.home_score > m.away_score)
						OR (p.home_score < p.away_score AND m.home_score < m.away_score)
						OR (p.home_score = p.away_score AND m.home_score = m.away_score) THEN 1
					ELSE 0 END END AS points,
					CASE WHEN m.status = 'finished' THEN m.finished_at + interval '1 hour' END AS due
				FROM predictions p JOIN matches m ON m.id = p.match_id
			)
			SELECT count(*) FROM expected
			WHERE (awarded_points, calculated_at, result_type) IS DISTINCT FROM
				(points, due, CASE points WHEN 3 THEN 'exact_score' WHEN 1 THEN 'outcome' WHEN 0 THEN 'missed' END)
		`).Scan(&invalid)
		if err != nil || invalid != 0 {
			t.Fatalf("incorrect prediction calculations = %d: %v", invalid, err)
		}
	}
	checkScoring()

	if _, err := db.Exec("CREATE TEMP TABLE original_predictions AS TABLE predictions"); err != nil {
		t.Fatal(err)
	}
	run()
	err = db.QueryRow(`SELECT count(*) FROM original_predictions o FULL JOIN predictions p USING (id)
		WHERE to_jsonb(o) IS DISTINCT FROM to_jsonb(p)`).Scan(&invalid)
	if err != nil || invalid != 0 {
		t.Fatalf("changed predictions after identical rerun = %d: %v", invalid, err)
	}

	// The match seed preserves a later result for a scheduled fixture.
	var matchID int64
	err = db.QueryRow(`UPDATE matches SET status = 'finished', home_score = 2, away_score = 2,
		finished_at = scheduled_start_at + interval '2 hours'
		WHERE id = (SELECT min(p.match_id) FROM predictions p JOIN matches m ON m.id = p.match_id
			JOIN tournament_stages s ON s.id = m.stage_id WHERE s.code = 'league-7' AND p.calculated_at IS NULL)
		RETURNING id`).Scan(&matchID)
	if err == sql.ErrNoRows {
		t.Log("all fixture predictions are already calculated")
		return
	}
	if err != nil {
		t.Fatal(err)
	}
	// Keep user edits when the match finishes.
	if _, err := db.Exec("UPDATE predictions SET home_score = 99 WHERE match_id = $1", matchID); err != nil {
		t.Fatal(err)
	}
	run()
	checkScoring()
	var updated int
	err = db.QueryRow(`SELECT count(*) FROM predictions p JOIN original_predictions o USING (id)
		WHERE p.match_id = $1 AND p.created_at = o.created_at AND p.updated_at > o.updated_at
			AND (p.home_score, p.away_score) = (99, o.away_score)
			AND o.calculated_at IS NULL AND p.calculated_at IS NOT NULL`, matchID).Scan(&updated)
	if err != nil || updated != 9 {
		t.Fatalf("newly calculated predictions = %d, want 9: %v", updated, err)
	}
}
