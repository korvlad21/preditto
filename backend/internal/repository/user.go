package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/lib/pq"

	usersdto "preditto/internal/dto/users"
	"preditto/internal/model"
)

const (
	pgCodeUniqueViolation     = "23505"
	pgCodeForeignKeyViolation = "23503"
)

var (
	ErrUsernameExists       = errors.New("username already exists")
	ErrEmailExists          = errors.New("email already exists")
	ErrFavoriteTeamNotFound = errors.New("favorite team not found")
	ErrInvalidAvatarURL     = errors.New("avatar URL must match the stored user avatar")
	// Retain a new file if the server cannot determine whether COMMIT succeeded.
	ErrUserCommitUncertain = errors.New("user transaction commit outcome uncertain")
)

type UserRepository struct {
	db    *sql.DB
	query queryDB
}

func NewUserRepository(db *sql.DB) *UserRepository {
	return &UserRepository{db: db, query: db}
}

type UserUpdateResult struct {
	User              model.UserInfo
	ObsoleteAvatarURL string
}

// UpdateUser serializes profile updates and atomically writes both tables.
// uploadedURL is trusted output from AvatarStore, never a client-supplied path.
func (r *UserRepository) UpdateUser(ctx context.Context, req usersdto.UpdateUserRequest, uploadedURL *string) (UserUpdateResult, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return UserUpdateResult{}, fmt.Errorf("begin user update: %w", err)
	}
	defer tx.Rollback()
	var id int64
	// UPDATE also locks the account, serializing profile writes for this user.
	if err := tx.QueryRowContext(ctx, `UPDATE users SET email = $1 WHERE id = $2 RETURNING id`, req.Email, req.UserID).Scan(&id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return UserUpdateResult{}, ErrNotFound
		}
		return UserUpdateResult{}, fmt.Errorf("update user: %w", userWriteError(err))
	}
	// An address change invalidates both code and token, including a later change back.
	if _, err := tx.ExecContext(ctx, `DELETE FROM password_resets WHERE user_id = $1 AND email <> $2`, id, req.Email); err != nil {
		return UserUpdateResult{}, fmt.Errorf("invalidate password reset: %w", err)
	}
	// Read the actual previous URL under the account lock, never from the
	// middleware snapshot. Clients cannot assign another profile's URL.
	var obsoleteURL string
	if uploadedURL != nil || req.AvatarURL != nil {
		var currentURL *string
		var shared bool
		err := tx.QueryRowContext(ctx, `
			SELECT p.avatar_url, EXISTS (
				SELECT 1 FROM user_info other
				WHERE other.user_id <> p.user_id AND other.avatar_url = p.avatar_url
			)
			FROM user_info p WHERE p.user_id = $1 FOR UPDATE OF p
		`, id).Scan(&currentURL, &shared)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return UserUpdateResult{}, fmt.Errorf("lock user profile: %w", err)
		}
		if uploadedURL == nil && *req.AvatarURL != "" {
			if currentURL == nil || *req.AvatarURL != *currentURL {
				return UserUpdateResult{}, ErrInvalidAvatarURL
			}
		} else if currentURL != nil && !shared {
			obsoleteURL = *currentURL
		}
	}
	avatarURL := req.AvatarURL
	if uploadedURL != nil {
		avatarURL = uploadedURL
	}
	_, err = tx.ExecContext(ctx, `
		INSERT INTO user_info (user_id, first_name, last_name, favorite_team_id, avatar_url)
		VALUES ($1, $2, $3, NULLIF($4::bigint, 0), NULLIF($5::text, ''))
		ON CONFLICT (user_id) DO UPDATE SET
			first_name = COALESCE(EXCLUDED.first_name, user_info.first_name),
			last_name = COALESCE(EXCLUDED.last_name, user_info.last_name),
			favorite_team_id = CASE WHEN $4::bigint IS NULL THEN user_info.favorite_team_id ELSE EXCLUDED.favorite_team_id END,
			avatar_url = CASE WHEN $5::text IS NULL THEN user_info.avatar_url ELSE EXCLUDED.avatar_url END
	`, id, req.FirstName, req.LastName, req.FavoriteTeamID, avatarURL)
	if err != nil {
		return UserUpdateResult{}, fmt.Errorf("update user profile: %w", userWriteError(err))
	}
	user, err := (&UserRepository{query: tx}).GetUserInfo(ctx, id)
	if err != nil {
		return UserUpdateResult{}, err
	}
	if err := tx.Commit(); err != nil {
		return UserUpdateResult{}, fmt.Errorf("commit user update: %w", errors.Join(ErrUserCommitUncertain, err))
	}
	return UserUpdateResult{User: user, ObsoleteAvatarURL: obsoleteURL}, nil
}

// CreateUser must be called within InTransaction so profile failures roll back users.
func (r *UserRepository) CreateUser(ctx context.Context, user *model.User) error {
	err := r.query.QueryRowContext(ctx, `
		INSERT INTO users (username, email, password_hash, status)
		VALUES ($1, $2, $3, $4) RETURNING id
	`, user.Username, user.Email, user.PasswordHash, user.Status).Scan(&user.ID)
	if err != nil {
		return userWriteError(err)
	}
	_, err = r.query.ExecContext(ctx, `
		INSERT INTO user_info (user_id, first_name, last_name, favorite_team_id)
		VALUES ($1, $2, $3, $4)
	`, user.ID, user.FirstName, user.LastName, user.FavoriteTeamID)
	return userWriteError(err)
}

func userWriteError(err error) error {
	var pg *pq.Error
	if errors.As(err, &pg) {
		switch {
		case pg.Code == pgCodeUniqueViolation && pg.Constraint == "users_username_key":
			return ErrUsernameExists
		case pg.Code == pgCodeUniqueViolation && pg.Constraint == "users_email_key":
			return ErrEmailExists
		case pg.Code == pgCodeForeignKeyViolation && pg.Constraint == "user_info_favorite_team_id_fkey":
			return ErrFavoriteTeamNotFound
		case pg.Code == pgCodeForeignKeyViolation && pg.Constraint == "user_info_selected_tournament_id_fkey":
			return ErrTournamentNotFound
		}
	}
	return err
}

// UpdateSelectedTournament updates an existing profile; nil clears the selection.
func (r *UserRepository) UpdateSelectedTournament(ctx context.Context, userID int64, tournamentID *int64) error {
	result, err := r.query.ExecContext(ctx, `
		UPDATE user_info SET selected_tournament_id = $1 WHERE user_id = $2
	`, tournamentID, userID)
	if err != nil {
		return fmt.Errorf("update selected tournament: %w", userWriteError(err))
	}
	rows, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("selected tournament rows affected: %w", err)
	}
	if rows == 0 {
		return ErrNotFound
	}
	return nil
}

const userSelect = `SELECT u.id, u.username, u.email, u.password_hash, u.status,
	COALESCE(i.first_name, ''), COALESCE(i.last_name, ''), i.favorite_team_id
	FROM users u LEFT JOIN user_info i ON i.user_id = u.id `

func (r *UserRepository) FindUserByLogin(ctx context.Context, login string) (model.User, error) {
	return scanUser(r.query.QueryRowContext(ctx, userSelect+`WHERE u.username = $1 OR u.email = $1`, login))
}

func (r *UserRepository) GetUserInfo(ctx context.Context, id int64) (model.UserInfo, error) {
	var user model.UserInfo
	err := r.query.QueryRowContext(ctx, `
		SELECT u.id, u.username, u.email, u.status, u.created_at,
			i.first_name, i.last_name, i.avatar_url, i.favorite_team_id, i.selected_tournament_id,
			ARRAY(
				SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id
				WHERE ur.user_id = u.id ORDER BY r.code
			)
		FROM users u LEFT JOIN user_info i ON i.user_id = u.id
		WHERE u.id = $1
	`, id).Scan(&user.ID, &user.Username, &user.Email, &user.Status, &user.CreatedAt,
		&user.FirstName, &user.LastName, &user.AvatarURL, &user.FavoriteTeamID, &user.SelectedTournamentID,
		pq.Array(&user.Roles))
	if errors.Is(err, sql.ErrNoRows) {
		return model.UserInfo{}, ErrNotFound
	}
	if err != nil {
		return model.UserInfo{}, fmt.Errorf("get user info: %w", err)
	}
	return user, nil
}

// LockUser prevents status changes while a new session is being issued.
func (r *UserRepository) LockUser(ctx context.Context, id int64) (model.User, error) {
	return scanUser(r.query.QueryRowContext(ctx, userSelect+`WHERE u.id = $1 FOR SHARE OF u`, id))
}

func scanUser(row *sql.Row) (model.User, error) {
	var user model.User
	err := row.Scan(&user.ID, &user.Username, &user.Email, &user.PasswordHash, &user.Status,
		&user.FirstName, &user.LastName, &user.FavoriteTeamID)
	if errors.Is(err, sql.ErrNoRows) {
		return model.User{}, ErrNotFound
	}
	return user, err
}
