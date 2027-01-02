package router

import (
	"github.com/gin-gonic/gin"

	"preditto/internal/handler"
	"preditto/internal/middleware"
)

// RegisterPredictionRoutes expects RequireAuth and LoadUser on the API group.
func RegisterPredictionRoutes(api *gin.RouterGroup, predictions *handler.PredictionHandler, participants middleware.ParticipantInfoLoader) {
	routes := api.Group("/predictions", middleware.LoadParticipant(participants))
	routes.POST("/get_stages", predictions.GetStages)
	routes.POST("/get_view_stages", predictions.GetViewStages)
	routes.POST("/get_stage", predictions.GetStage)
	routes.POST("/get_view_stage", predictions.GetViewStage)
	routes.POST("/get_finished_matches", predictions.GetFinishedMatches)
	routes.POST("/get_finished_match", predictions.GetFinishedMatch)
	routes.POST("/get_match_predictions", predictions.GetMatchPredictions)
	routes.POST("/get_user_predictions", predictions.GetUserPredictions)
	routes.POST("/save_predictions", predictions.SavePredictions)
	routes.POST("/save_prediction", predictions.SavePrediction)
}
