package service

import (
	"context"
	"errors"
	"fmt"

	"preditto/internal/model"
	"preditto/internal/repository"
)

var ErrTournamentUpdateFailed = errors.New("tournament selection update failed")

type TournamentService struct {
	repo         *repository.TournamentRepository
	users        *repository.UserRepository
	participants *TournamentParticipantService
}

func NewTournamentService(repo *repository.TournamentRepository, users *repository.UserRepository, participants *TournamentParticipantService) *TournamentService {
	return &TournamentService{repo: repo, users: users, participants: participants}
}

func (s *TournamentService) SelectTournament(ctx context.Context, userID, tournamentID int64) error {
	if _, err := s.participants.GetParticipantInfo(ctx, userID, tournamentID); err != nil {
		if !errors.Is(err, repository.ErrNotFound) {
			return err
		}
		// The participant's foreign key guarantees existence on the success path.
		exists, err := s.repo.Exists(ctx, tournamentID)
		if err != nil {
			return err
		}
		if !exists {
			return repository.ErrTournamentNotFound
		}
		return repository.ErrParticipantNotFound
	}
	if err := s.users.UpdateSelectedTournament(ctx, userID, &tournamentID); err != nil {
		return fmt.Errorf("%w: %w", ErrTournamentUpdateFailed, err)
	}
	return nil
}

func (s *TournamentService) GetAllTournaments(ctx context.Context, userID int64, status string, isParticipate *bool, selectedTournamentID *int64) ([]model.Tournament, error) {
	if status == "all" {
		status = ""
	}
	tournaments, err := s.repo.GetAllTournaments(ctx, userID, status, isParticipate)
	if err != nil {
		return nil, err
	}
	for i := range tournaments {
		tournaments[i].IsSelectedTournament = selectedTournamentID != nil && tournaments[i].ID == *selectedTournamentID
	}
	return tournaments, nil
}
