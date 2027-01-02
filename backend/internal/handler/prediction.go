package handler

import (
	"errors"
	"net/http"
	"sort"
	"strconv"

	"github.com/gin-gonic/gin"

	predictionsdto "preditto/internal/dto/predictions"
	"preditto/internal/middleware"
	"preditto/internal/repository"
	"preditto/internal/response"
	"preditto/internal/service"
)

type PredictionHandler struct {
	service *service.PredictionService
}

func NewPredictionHandler(service *service.PredictionService) *PredictionHandler {
	return &PredictionHandler{service: service}
}

type predictionContext struct {
	userID        int64
	tournamentID  int64
	participantID int64
}

// LoadUser and LoadParticipant must have populated both snapshots before the handler runs.
func getPredictionContext(c *gin.Context) *predictionContext {
	user, hasUser := middleware.CurrentUser(c)
	participant, hasParticipant := middleware.CurrentParticipant(c)
	if !hasUser || user.SelectedTournamentID == nil || !hasParticipant {
		response.AbortError(c, http.StatusInternalServerError, response.InternalError)
		return nil
	}
	return &predictionContext{
		userID:        user.ID,
		tournamentID:  *user.SelectedTournamentID,
		participantID: participant.ID,
	}
}

// GetStages lists the selected tournament's stages with the active participant's progress.
// @Summary Get tournament stages for predictions
// @Tags Predictions
// @Description Uses the authenticated user's tournament selection and active participation. Stages are ordered by sequence_no then id. Stages without matches or predictions have zero counts. An empty tournament returns data: []. Cache-Control: no-store.
// @Produce json
// @Success 200 {object} apidocs.Success{data=[]model.TournamentStage}
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED or TOURNAMENT_PARTICIPANT_NOT_FOUND"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_stages [post]
func (h *PredictionHandler) GetStages(c *gin.Context) {
	ctx := getPredictionContext(c)
	if ctx == nil {
		return
	}
	stages, err := h.service.GetStages(c.Request.Context(), ctx.tournamentID, ctx.participantID)
	if err != nil {
		_ = c.Error(err)
		response.AbortError(c, http.StatusInternalServerError, response.InternalError)
		return
	}
	response.Success(c, http.StatusOK, stages)
}

// GetViewStages lists stages available for viewing participants' predictions.
// @Summary Get stages with finished matches
// @Tags Predictions
// @Description Requires active participation in the selected tournament. Includes stages with at least one finished match regardless of stage status, ordered by descending sequence_no then ascending id. Returns data: [] when none qualify. Cache-Control: no-store.
// @Produce json
// @Success 200 {object} apidocs.Success{data=[]model.ViewTournamentStage}
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED or TOURNAMENT_PARTICIPANT_NOT_FOUND"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_view_stages [post]
func (h *PredictionHandler) GetViewStages(c *gin.Context) {
	ctx := getPredictionContext(c)
	if ctx == nil {
		return
	}
	stages, err := h.service.GetViewStages(c.Request.Context(), ctx.tournamentID)
	if err != nil {
		_ = c.Error(err)
		response.AbortError(c, http.StatusInternalServerError, response.InternalError)
		return
	}
	response.Success(c, http.StatusOK, stages)
}

// GetStage returns one stage in the selected tournament with the active participant's progress.
// @Summary Get a tournament stage for predictions
// @Tags Predictions
// @Description Uses the authenticated user's tournament selection and active participation. The stage ID is read from the JSON body. Stages without matches or predictions have zero counts. Cache-Control: no-store.
// @Accept json
// @Param request body predictionsdto.GetStageRequest true "JSON request body"
// @Produce json
// @Success 200 {object} apidocs.Success{data=model.TournamentStage}
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST (invalid body or missing/invalid id)"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED, TOURNAMENT_PARTICIPANT_NOT_FOUND or TOURNAMENT_STAGE_NOT_FOUND"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_stage [post]
func (h *PredictionHandler) GetStage(c *gin.Context) {
	req := bindStageRead(c)
	if req == nil {
		return
	}
	stage, err := h.service.GetStage(c.Request.Context(), req.tournamentID, req.participantID, req.stageID)
	respondPredictionRead(c, stage, err, response.TournamentStageNotFound)
}

// GetViewStage returns one stage with scoring rules and match progress.
// @Summary Get a stage for viewing participants' predictions
// @Tags Predictions
// @Description Requires active participation in the selected tournament. Counts all matches and those with status finished, regardless of stage status. Stages with no matches return both counts as zero. Cache-Control: no-store.
// @Accept json
// @Param request body predictionsdto.GetStageRequest true "JSON request body"
// @Produce json
// @Success 200 {object} apidocs.Success{data=model.ViewTournamentStage}
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST (invalid body or missing/invalid id)"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED, TOURNAMENT_PARTICIPANT_NOT_FOUND or TOURNAMENT_STAGE_NOT_FOUND"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_view_stage [post]
func (h *PredictionHandler) GetViewStage(c *gin.Context) {
	req := bindStageRead(c)
	if req == nil {
		return
	}
	stage, err := h.service.GetViewStage(c.Request.Context(), req.tournamentID, req.stageID)
	respondPredictionRead(c, stage, err, response.TournamentStageNotFound)
}

// GetFinishedMatches returns only finished matches and their teams.
// @Summary Get finished matches for a tournament stage
// @Tags Predictions
// @Description Requires active participation in the selected tournament. Returns matches with status finished, ordered by scheduled_start_at then id, regardless of stage status. Includes prediction_lock_at and omits predictions. A stage with no finished matches returns data: []. Cache-Control: no-store.
// @Accept json
// @Param request body predictionsdto.GetStageRequest true "JSON request body"
// @Produce json
// @Success 200 {object} apidocs.Success{data=[]model.MatchWithTeams}
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST (invalid body or missing/invalid id)"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED, TOURNAMENT_PARTICIPANT_NOT_FOUND or TOURNAMENT_STAGE_NOT_FOUND"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_finished_matches [post]
func (h *PredictionHandler) GetFinishedMatches(c *gin.Context) {
	req := bindStageRead(c)
	if req == nil {
		return
	}
	matches, err := h.service.GetFinishedMatches(c.Request.Context(), req.tournamentID, req.stageID)
	respondPredictionRead(c, matches, err, response.TournamentStageNotFound)
}

// GetFinishedMatch returns a finished match with its teams and stage.
// @Summary Get a finished match
// @Tags Predictions
// @Description Requires active participation in the selected tournament. The body id identifies a match. Missing matches, matches outside the selected tournament and matches without status finished return MATCH_NOT_FOUND. Cache-Control: no-store.
// @Accept json
// @Param request body predictionsdto.GetMatchRequest true "JSON request body"
// @Produce json
// @Success 200 {object} apidocs.Success{data=model.FinishedMatch}
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST (invalid body or missing/invalid id)"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED, TOURNAMENT_PARTICIPANT_NOT_FOUND or MATCH_NOT_FOUND"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_finished_match [post]
func (h *PredictionHandler) GetFinishedMatch(c *gin.Context) {
	var req predictionsdto.GetMatchRequest
	ctx := bindPredictionRead(c, &req)
	if ctx == nil {
		return
	}
	match, err := h.service.GetFinishedMatch(c.Request.Context(), ctx.tournamentID, req.ID)
	respondPredictionRead(c, match, err, response.MatchNotFound)
}

// GetMatchPredictions returns participant predictions and outcome counts for a finished match.
// @Summary Get predictions for a finished match
// @Tags Predictions
// @Description Requires active participation in the selected tournament. Returns all predictions by active participants in that tournament, ordered by awarded_points descending (nulls last), username and participant_id. Statistics count predicted outcomes and group non-null results by result_type (exact_score, outcome, missed). A finished match without eligible predictions returns an empty list and zero counts. Cache-Control: no-store.
// @Accept json
// @Param request body predictionsdto.GetMatchRequest true "JSON request body"
// @Produce json
// @Success 200 {object} apidocs.Success{data=model.MatchPredictions}
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST (invalid body or missing/invalid id)"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED, TOURNAMENT_PARTICIPANT_NOT_FOUND or MATCH_NOT_FOUND (missing, outside the selected tournament or not finished)"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_match_predictions [post]
func (h *PredictionHandler) GetMatchPredictions(c *gin.Context) {
	var req predictionsdto.GetMatchRequest
	ctx := bindPredictionRead(c, &req)
	if ctx == nil {
		return
	}
	result, err := h.service.GetMatchPredictions(c.Request.Context(), ctx.tournamentID, ctx.participantID, req.ID)
	respondPredictionRead(c, result, err, response.MatchNotFound)
}

// GetUserPredictions returns the stage's matches and the current participant's predictions.
// @Summary Get stage matches with my predictions
// @Tags Predictions
// @Description Uses the authenticated user's selected tournament and active participant. Matches are ordered by scheduled_start_at then id. A missing prediction is null. An empty stage returns data: []. Cache-Control: no-store.
// @Accept json
// @Param request body predictionsdto.GetStageRequest true "JSON request body"
// @Produce json
// @Success 200 {object} apidocs.Success{data=[]model.MatchWithPrediction}
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST (invalid body or missing/invalid id)"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED, TOURNAMENT_PARTICIPANT_NOT_FOUND or TOURNAMENT_STAGE_NOT_FOUND"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/get_user_predictions [post]
func (h *PredictionHandler) GetUserPredictions(c *gin.Context) {
	req := bindStageRead(c)
	if req == nil {
		return
	}
	matches, err := h.service.GetUserPredictions(c.Request.Context(), req.tournamentID, req.participantID, req.stageID)
	respondPredictionRead(c, matches, err, response.TournamentStageNotFound)
}

type stageRead struct {
	predictionContext
	stageID int64
}

func bindStageRead(c *gin.Context) *stageRead {
	var req predictionsdto.GetStageRequest
	ctx := bindPredictionRead(c, &req)
	if ctx == nil {
		return nil
	}
	return &stageRead{predictionContext: *ctx, stageID: req.ID}
}

func bindPredictionRead(c *gin.Context, req any) *predictionContext {
	ctx := getPredictionContext(c)
	if ctx == nil {
		return nil
	}
	if err := c.ShouldBindJSON(req); err != nil {
		response.AbortError(c, http.StatusBadRequest, response.InvalidRequest)
		return nil
	}
	return ctx
}

func respondPredictionRead(c *gin.Context, data any, err error, notFoundCode string) {
	if errors.Is(err, repository.ErrNotFound) {
		response.AbortError(c, http.StatusNotFound, notFoundCode)
		return
	}
	if err != nil {
		_ = c.Error(err)
		response.AbortError(c, http.StatusInternalServerError, response.InternalError)
		return
	}
	response.Success(c, http.StatusOK, data)
}

// SavePrediction creates or updates the active participant's score prediction.
// @Summary Save my prediction for one match
// @Tags Predictions
// @Description Uses the selected tournament and authenticated participant. The stage must have opened (a null opening time is closed), the match deadline must be in the future, and live or finished matches are closed. Calculated predictions are final. Returns success after an insert or update. Cache-Control: no-store.
// @Accept json
// @Param request body predictionsdto.SavePredictionRequest true "Match ID and predicted home and away scores (zero is valid)"
// @Produce json
// @Success 200 {object} apidocs.EmptySuccess
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST (invalid body, missing, null or out-of-range field)"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED, TOURNAMENT_PARTICIPANT_NOT_FOUND or MATCH_NOT_FOUND"
// @Failure 409 {object} apidocs.Error "PREDICTIONS_NOT_OPEN, PREDICTION_LOCKED or PREDICTION_ALREADY_CALCULATED"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR"
// @Security BearerAuth
// @Router /api/predictions/save_prediction [post]
func (h *PredictionHandler) SavePrediction(c *gin.Context) {
	ctx := getPredictionContext(c)
	if ctx == nil {
		return
	}
	var req predictionsdto.SavePredictionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.AbortError(c, http.StatusBadRequest, response.InvalidRequest)
		return
	}
	err := h.service.SavePrediction(c.Request.Context(), ctx.tournamentID, ctx.participantID, ctx.userID, req.MatchID, *req.HomeScore, *req.AwayScore)
	if err != nil {
		status, code := predictionSaveError(c, err)
		response.AbortError(c, status, code)
		return
	}
	response.Success(c, http.StatusOK, nil)
}

func predictionSaveError(c *gin.Context, err error) (int, string) {
	switch {
	case errors.Is(err, repository.ErrParticipantNotFound):
		return http.StatusNotFound, response.TournamentParticipantNotFound
	case errors.Is(err, repository.ErrNotFound):
		return http.StatusNotFound, response.MatchNotFound
	case errors.Is(err, repository.ErrPredictionsNotOpen):
		return http.StatusConflict, response.PredictionsNotOpen
	case errors.Is(err, repository.ErrPredictionLocked):
		return http.StatusConflict, response.PredictionLocked
	case errors.Is(err, repository.ErrPredictionCalculated):
		return http.StatusConflict, response.PredictionAlreadyCalculated
	default:
		_ = c.Error(err)
		return http.StatusInternalServerError, response.InternalError
	}
}

// SavePredictions saves each match independently for the active participant.
// @Summary Save predictions for multiple matches
// @Tags Predictions
// @Description Send a nonempty predictions object keyed by decimal match ID. Each key must match the nested match_id. All entries are validated before saving. Each valid submission follows the single-match eligibility rules. On a save failure, processing continues and successful changes persist.
// @Accept json
// @Produce json
// @Param request body predictionsdto.SavePredictionsRequest true "Predictions keyed by match ID, with both scores required (zero is valid)"
// @Success 200 {object} apidocs.EmptySuccess "All predictions saved"
// @Failure 400 {object} apidocs.Error "INVALID_REQUEST"
// @Failure 401 {object} apidocs.Error "UNAUTHORIZED"
// @Failure 404 {object} apidocs.Error "USER_NOT_FOUND, TOURNAMENT_NOT_SELECTED or TOURNAMENT_PARTICIPANT_NOT_FOUND"
// @Failure 422 {object} predictionsdto.BatchSaveError "Only failed saves appear in details: MATCH_NOT_FOUND, TOURNAMENT_PARTICIPANT_NOT_FOUND, PREDICTIONS_NOT_OPEN, PREDICTION_LOCKED, PREDICTION_ALREADY_CALCULATED or INTERNAL_ERROR"
// @Failure 500 {object} apidocs.Error "INTERNAL_ERROR before processing the batch"
// @Security BearerAuth
// @Router /api/predictions/save_predictions [post]
func (h *PredictionHandler) SavePredictions(c *gin.Context) {
	ctx := getPredictionContext(c)
	if ctx == nil {
		return
	}
	var req predictionsdto.SavePredictionsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.AbortError(c, http.StatusBadRequest, response.InvalidRequest)
		return
	}
	for key, p := range req.Predictions {
		if key != strconv.FormatInt(p.MatchID, 10) {
			response.AbortError(c, http.StatusBadRequest, response.InvalidRequest)
			return
		}
	}
	failures := h.service.SavePredictions(c.Request.Context(), ctx.tournamentID, ctx.participantID, ctx.userID, req.Predictions)
	if len(failures) == 0 {
		response.Success(c, http.StatusOK, nil)
		return
	}
	details := make([]predictionsdto.MatchSaveError, 0, len(failures))
	for id, err := range failures {
		_, code := predictionSaveError(c, err)
		details = append(details, predictionsdto.MatchSaveError{MatchID: id, Error: code})
	}
	sort.Slice(details, func(i, j int) bool { return details[i].MatchID < details[j].MatchID })
	c.AbortWithStatusJSON(http.StatusUnprocessableEntity, predictionsdto.BatchSaveError{Error: response.PredictionsBatchRejected, Details: details})
}
