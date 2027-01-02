package service

import (
	"context"

	predictionsdto "preditto/internal/dto/predictions"
	"preditto/internal/model"
	"preditto/internal/repository"
)

type PredictionService struct {
	stages      *repository.TournamentStageRepository
	predictions *repository.PredictionRepository
}

func NewPredictionService(stages *repository.TournamentStageRepository, predictions *repository.PredictionRepository) *PredictionService {
	return &PredictionService{stages: stages, predictions: predictions}
}

func (s *PredictionService) GetStages(ctx context.Context, tournamentID, participantID int64) ([]model.TournamentStage, error) {
	return s.stages.GetStages(ctx, tournamentID, participantID)
}

func (s *PredictionService) GetViewStages(ctx context.Context, tournamentID int64) ([]model.ViewTournamentStage, error) {
	return s.stages.GetViewStages(ctx, tournamentID)
}

func (s *PredictionService) GetStage(ctx context.Context, tournamentID, participantID, stageID int64) (model.TournamentStage, error) {
	return s.stages.GetStage(ctx, tournamentID, participantID, stageID)
}

func (s *PredictionService) GetViewStage(ctx context.Context, tournamentID, stageID int64) (model.ViewTournamentStage, error) {
	return s.stages.GetViewStage(ctx, tournamentID, stageID)
}

func (s *PredictionService) GetFinishedMatches(ctx context.Context, tournamentID, stageID int64) ([]model.MatchWithTeams, error) {
	return s.predictions.GetFinishedMatches(ctx, tournamentID, stageID)
}

func (s *PredictionService) GetFinishedMatch(ctx context.Context, tournamentID, matchID int64) (model.FinishedMatch, error) {
	return s.predictions.GetFinishedMatch(ctx, tournamentID, matchID)
}

func (s *PredictionService) GetMatchPredictions(ctx context.Context, tournamentID, participantID, matchID int64) (model.MatchPredictions, error) {
	predictions, err := s.predictions.GetMatchPredictions(ctx, tournamentID, matchID)
	if err != nil {
		return model.MatchPredictions{}, err
	}
	stats := model.PredictionStatistics{CountPredictions: int64(len(predictions))}
	for i := range predictions {
		p := &predictions[i]
		p.IsCurrentUser = p.ParticipantID == participantID
		switch {
		case p.HomeScore > p.AwayScore:
			stats.HomeWin++
		case p.HomeScore < p.AwayScore:
			stats.AwayWin++
		default:
			stats.Draw++
		}

		if p.ResultType == nil {
			continue
		}
		switch *p.ResultType {
		case model.PredictionResultExactScore:
			stats.ExactScore++
		case model.PredictionResultOutcome:
			stats.Outcome++
		case model.PredictionResultMissed:
			stats.Missed++
		}
	}
	return model.MatchPredictions{Statistics: stats, Predictions: predictions}, nil
}

func (s *PredictionService) GetUserPredictions(ctx context.Context, tournamentID, participantID, stageID int64) ([]model.MatchWithPrediction, error) {
	return s.predictions.GetUserPredictions(ctx, tournamentID, participantID, stageID)
}

func (s *PredictionService) SavePrediction(ctx context.Context, tournamentID, participantID, userID, matchID int64, homeScore, awayScore int16) error {
	return s.predictions.SavePrediction(ctx, tournamentID, participantID, userID, matchID, homeScore, awayScore)
}

func (s *PredictionService) SavePredictions(ctx context.Context, tournamentID, participantID, userID int64, predictions map[string]predictionsdto.SavePredictionRequest) map[int64]error {
	failures := make(map[int64]error)
	for _, p := range predictions {
		if err := s.predictions.SavePrediction(ctx, tournamentID, participantID, userID, p.MatchID, *p.HomeScore, *p.AwayScore); err != nil {
			failures[p.MatchID] = err
		}
	}
	return failures
}
