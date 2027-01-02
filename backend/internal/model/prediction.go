package model

import "time"

type MatchWithTeams struct {
	Match    Match     `json:"match"`
	HomeTeam MatchTeam `json:"home_team"`
	AwayTeam MatchTeam `json:"away_team"`
}

type FinishedMatch struct {
	Stage struct {
		ID   int64  `json:"id" format:"int64"`
		Name string `json:"name"`
	} `json:"stage"`
	MatchWithTeams
}

type MatchWithPrediction struct {
	MatchWithTeams
	Prediction *Prediction `json:"prediction" extensions:"x-nullable"`
}

type Match struct {
	ID               int64      `json:"id" format:"int64"`
	HomeScore        *int16     `json:"home_score" extensions:"x-nullable"`
	AwayScore        *int16     `json:"away_score" extensions:"x-nullable"`
	ScheduledStartAt time.Time  `json:"scheduled_start_at" format:"date-time"`
	PredictionLockAt time.Time  `json:"prediction_lock_at" format:"date-time"`
	ActualStartAt    *time.Time `json:"actual_start_at" format:"date-time" extensions:"x-nullable"`
	FinishedAt       *time.Time `json:"finished_at" format:"date-time" extensions:"x-nullable"`
	Status           string     `json:"status" enums:"scheduled,live,finished,postponed,cancelled"`
}

type MatchTeam struct {
	ID        int64   `json:"id" format:"int64"`
	Name      string  `json:"name"`
	ShortName *string `json:"short_name" extensions:"x-nullable"`
	LogoURL   *string `json:"logo_url" extensions:"x-nullable"`
}

type Prediction struct {
	ID int64 `json:"id" format:"int64"`
	PredictionDetails
}

const (
	PredictionResultExactScore = "exact_score"
	PredictionResultOutcome    = "outcome"
	PredictionResultMissed     = "missed"
)

type PredictionDetails struct {
	HomeScore     int16   `json:"home_score"`
	AwayScore     int16   `json:"away_score"`
	ResultType    *string `json:"result_type" enums:"exact_score,outcome,missed" extensions:"x-nullable"`
	AwardedPoints *int16  `json:"awarded_points" extensions:"x-nullable"`
}

type ParticipantPrediction struct {
	ParticipantID int64  `json:"participant_id" format:"int64"`
	Username      string `json:"username"`
	PredictionDetails
	IsCurrentUser bool `json:"is_current_user"`
}

type MatchPredictions struct {
	Statistics  PredictionStatistics    `json:"statistics"`
	Predictions []ParticipantPrediction `json:"predictions"`
}

// PredictionStatistics counts all predicted outcomes and available scoring results.
type PredictionStatistics struct {
	CountPredictions int64 `json:"count_predictions" format:"int64" minimum:"0"`
	HomeWin          int64 `json:"home_win" format:"int64" minimum:"0"`
	Draw             int64 `json:"draw" format:"int64" minimum:"0"`
	AwayWin          int64 `json:"away_win" format:"int64" minimum:"0"`
	ExactScore       int64 `json:"exact_score" format:"int64" minimum:"0"`
	// Correct outcome excluding exact scores.
	Outcome int64 `json:"outcome" format:"int64" minimum:"0"`
	Missed  int64 `json:"missed" format:"int64" minimum:"0"`
}
