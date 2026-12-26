package development

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
)

//go:embed champions_league_2026_27_predictions.json
var championsLeaguePredictions string

const predictionFixturesSQL = `
	WITH fixtures AS (
		SELECT f.stage, f.home, f.away, p.username,
			COALESCE(saved.home_score, p.home_score) AS home_score,
			COALESCE(saved.away_score, p.away_score) AS away_score,
			tp.id AS participant_id, m.id AS match_id, m.status, m.finished_at,
			m.home_score AS actual_home, m.away_score AS actual_away
		FROM jsonb_to_recordset($1::jsonb) AS f(stage text, home text, away text, predictions jsonb)
		LEFT JOIN LATERAL jsonb_to_recordset(f.predictions)
			AS p(username text, home_score smallint, away_score smallint) ON true
		LEFT JOIN tournaments t ON t.slug = $2
		LEFT JOIN users u ON u.username = p.username
		LEFT JOIN tournament_participants tp ON tp.tournament_id = t.id AND tp.user_id = u.id AND tp.status = 'active'
		LEFT JOIN tournament_stages s ON s.tournament_id = t.id AND s.code = f.stage
		LEFT JOIN teams h ON h.slug = f.home
		LEFT JOIN teams a ON a.slug = f.away
		LEFT JOIN matches m ON m.stage_id = s.id AND m.home_team_id = h.id AND m.away_team_id = a.id
		LEFT JOIN predictions saved ON f.stage = 'league-7'
			AND saved.participant_id = tp.id AND saved.match_id = m.id
	)
`

func seedPredictions(ctx context.Context, tx *sql.Tx) error {
	var problem string
	err := tx.QueryRowContext(ctx, predictionFixturesSQL+`
		SELECT concat(stage, ' ', home, ' vs ', away, ' (', username, '): ', issue)
		FROM (
			SELECT stage, home, away, username, CASE
				WHEN participant_id IS NULL THEN 'missing participant'
				WHEN match_id IS NULL THEN 'missing match'
				WHEN status = 'finished' AND (actual_home IS NULL OR actual_away IS NULL OR finished_at IS NULL)
					THEN 'finished match needs both scores and finished_at'
				WHEN count(*) OVER (PARTITION BY stage, home, away, username) > 1
					THEN 'duplicate prediction or ambiguous match'
			END AS issue
			FROM fixtures
		) checked WHERE issue IS NOT NULL LIMIT 1
	`, championsLeaguePredictions, championsLeague20262027Slug).Scan(&problem)
	if err == nil {
		return fmt.Errorf("%s: %s", championsLeague20262027Slug, problem)
	}
	if err != sql.ErrNoRows {
		return fmt.Errorf("resolve prediction fixtures: %w", err)
	}

	_, err = tx.ExecContext(ctx, predictionFixturesSQL+`
		, scored AS (
			SELECT participant_id, match_id, home_score, away_score, CASE
				WHEN status <> 'finished' THEN NULL
				WHEN (home_score, away_score) = (actual_home, actual_away) THEN 'exact_score'
				WHEN sign(home_score - away_score) = sign(actual_home - actual_away) THEN 'outcome'
				ELSE 'missed'
			END AS result_type,
			CASE WHEN status = 'finished' THEN finished_at + interval '1 hour' END AS calculated_at
			FROM fixtures
		)
		INSERT INTO predictions AS p (participant_id, match_id, home_score, away_score,
			result_type, awarded_points, calculated_at, created_at, updated_at)
		SELECT participant_id, match_id, home_score, away_score, result_type,
			CASE result_type WHEN 'exact_score' THEN 3 WHEN 'outcome' THEN 1 WHEN 'missed' THEN 0 END,
			calculated_at, CURRENT_TIMESTAMP AT TIME ZONE 'UTC', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
		FROM scored
		ON CONFLICT (participant_id, match_id) DO UPDATE SET
			home_score = EXCLUDED.home_score, away_score = EXCLUDED.away_score,
			result_type = EXCLUDED.result_type, awarded_points = EXCLUDED.awarded_points,
			calculated_at = EXCLUDED.calculated_at, updated_at = EXCLUDED.updated_at
		WHERE (p.home_score, p.away_score, p.result_type, p.awarded_points, p.calculated_at)
			IS DISTINCT FROM (EXCLUDED.home_score, EXCLUDED.away_score, EXCLUDED.result_type,
				EXCLUDED.awarded_points, EXCLUDED.calculated_at)
	`, championsLeaguePredictions, championsLeague20262027Slug)
	if err != nil {
		return fmt.Errorf("upsert predictions for %s: %w", championsLeague20262027Slug, err)
	}
	return nil
}
