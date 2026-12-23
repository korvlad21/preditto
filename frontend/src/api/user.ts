import type { User, UserInfo } from '../types/user.ts'
import { authPost, authPut } from './session.ts'
import { getAllTeams } from './teams.ts'

// Concurrent callers (e.g. StrictMode's double effect run, several components) share one
// in-flight request. The result is not cached after it settles: the profile can change.
let userInfoRequest: Promise<UserInfo> | null = null

// POST /api/user/get_user_info (backend/docs/user.md): account, profile and roles.
export function getUserInfo(): Promise<UserInfo> {
  if (!userInfoRequest) {
    userInfoRequest = authPost<UserInfo>('/api/user/get_user_info').finally(() => {
      userInfoRequest = null
    })
  }
  return userInfoRequest
}

async function resolveFavoriteTeam(teamId: number | null): Promise<User['favoriteTeam']> {
  if (teamId === null) return null
  try {
    const team = (await getAllTeams()).find((item) => item.id === teamId)
    return team ? { id: team.id, name: team.name, logoUrl: team.logo_url } : null
  } catch {
    // The profile is still usable without the team details.
    return undefined
  }
}

export interface ProfileUpdate {
  firstName: string
  lastName: string
  email: string
  favoriteTeamId: number | null
  // undefined: keep the current avatar; null: remove it; File: upload a new one.
  avatar?: File | null
}

export async function updateProfile(user: User, update: ProfileUpdate): Promise<User> {
  // Omission preserves nullable fields, including a favorite whose details failed to load.
  const data = {
    user_id: user.id,
    email: update.email,
    first_name: update.firstName === (user.firstName ?? '') ? undefined : update.firstName.trim(),
    last_name: update.lastName === (user.lastName ?? '') ? undefined : update.lastName.trim(),
    favorite_team_id: update.favoriteTeamId === (user.favoriteTeam?.id ?? null)
      ? undefined
      : update.favoriteTeamId ?? 0,
    avatar_url: update.avatar === null ? '' : undefined,
  }
  let body: typeof data | FormData = data
  if (update.avatar) {
    body = new FormData()
    body.append('data', JSON.stringify(data))
    body.append('avatar', update.avatar)
  }
  return toUser(await authPut<UserInfo>('/api/user/update_user', body))
}

// The signed-in user for the UI. get_user_info returns only favorite_team_id, so the
// team name and logo come from the (page-load cached) teams directory.
export function getCurrentUser(): Promise<User> {
  return getUserInfo().then(toUser)
}

async function toUser(info: UserInfo): Promise<User> {
  return {
    id: info.id,
    login: info.username,
    firstName: info.first_name ?? undefined,
    lastName: info.last_name ?? undefined,
    email: info.email,
    avatarUrl: info.avatar_url,
    selectedTournamentId: info.selected_tournament_id,
    createdAt: info.created_at,
    roles: info.roles ?? [],
    favoriteTeam: await resolveFavoriteTeam(info.favorite_team_id),
  }
}
