package predictions

type BatchSaveError struct {
	Success bool             `json:"success" example:"false" enums:"false" validate:"required"`
	Error   string           `json:"error" enums:"PREDICTIONS_BATCH_REJECTED" validate:"required"`
	Details []MatchSaveError `json:"details" validate:"required"`
}

type MatchSaveError struct {
	MatchID int64  `json:"match_id" format:"int64" example:"17" validate:"required"`
	Error   string `json:"error" example:"MATCH_NOT_FOUND" validate:"required"`
}
