package response

import "github.com/gin-gonic/gin"

// Public error codes are stable translation keys for API clients.
const (
	InvalidResetCode              = "INVALID_RESET_CODE"
	InvalidResetToken             = "INVALID_RESET_TOKEN"
	TooManyRequests               = "TOO_MANY_REQUESTS"
	InvalidRequest                = "INVALID_REQUEST"
	InvalidCredentials            = "INVALID_CREDENTIALS"
	InvalidToken                  = "INVALID_TOKEN"
	Unauthorized                  = "UNAUTHORIZED"
	Forbidden                     = "FORBIDDEN"
	UserBlocked                   = "USER_BLOCKED"
	UsernameAlreadyExists         = "USERNAME_ALREADY_EXISTS"
	EmailAlreadyExists            = "EMAIL_ALREADY_EXISTS"
	FavoriteTeamNotFound          = "FAVORITE_TEAM_NOT_FOUND"
	TeamNotFound                  = "TEAM_NOT_FOUND"
	UserNotFound                  = "USER_NOT_FOUND"
	UserInfoNotFound              = "USER_INFO_NOT_FOUND"
	TournamentIDRequired          = "TOURNAMENT_ID_REQUIRED"
	InvalidTournamentID           = "INVALID_TOURNAMENT_ID"
	TournamentNotFound            = "TOURNAMENT_NOT_FOUND"
	TournamentNotSelected         = "TOURNAMENT_NOT_SELECTED"
	TournamentParticipantNotFound = "TOURNAMENT_PARTICIPANT_NOT_FOUND"
	TournamentStageNotFound       = "TOURNAMENT_STAGE_NOT_FOUND"
	MatchNotFound                 = "MATCH_NOT_FOUND"
	PredictionsBatchRejected      = "PREDICTIONS_BATCH_REJECTED"
	PredictionsNotOpen            = "PREDICTIONS_NOT_OPEN"
	PredictionLocked              = "PREDICTION_LOCKED"
	PredictionAlreadyCalculated   = "PREDICTION_ALREADY_CALCULATED"
	TournamentUpdateFailed        = "TOURNAMENT_UPDATE_FAILED"
	InternalError                 = "INTERNAL_ERROR"
	NotFound                      = "NOT_FOUND"
)

func AbortError(c *gin.Context, status int, code string) {
	c.AbortWithStatusJSON(status, struct {
		Success bool   `json:"success"`
		Error   string `json:"error"`
	}{Success: false, Error: code})
}
