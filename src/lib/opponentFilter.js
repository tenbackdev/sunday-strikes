// VS opponent — shared filter helpers. The filter is session-only (not persisted).
import { supabase } from './supabase'
import { fetchAllRows, fetchByIds } from './fetchAll'
import { oilLabel } from './oilType'

export function opponentName(profile) {
  return profile?.display_name || profile?.email || 'Opponent'
}

// Everyone the user has a VS match with, most-played first: [{ profile, count }].
export async function loadVsOpponents(userId) {
  const { data: rows } = await fetchAllRows(() => supabase
    .from('vs_matches')
    .select('id, submitter_id, opponent_id')
    .or(`submitter_id.eq.${userId},opponent_id.eq.${userId}`))
  if (!rows?.length) return []

  const counts = {}
  rows.forEach(m => {
    const id = m.submitter_id === userId ? m.opponent_id : m.submitter_id
    counts[id] = (counts[id] ?? 0) + 1
  })
  const ids = Object.keys(counts)
  const { data: profiles } = await fetchByIds('profiles', 'id, display_name, email, avatar_color', ids)
  const profileMap = Object.fromEntries((profiles ?? []).map(p => [p.id, p]))
  return ids
    .map(id => ({ profile: profileMap[id] ?? { id }, count: counts[id] }))
    .sort((a, b) => b.count - a.count)
}

// Narrow a Supabase `games` query to VS games against one opponent.
export function applyOpponentFilter(query, opponentId) {
  return opponentId ? query.eq('vs_opponent_id', opponentId) : query
}

// Client-side equivalent for enriched vs_matches rows (see useVsMatches).
export function matchesOpponent(match, opponentId) {
  return !opponentId || match.opponentProfile?.id === opponentId
}

// Empty-state wording under the global filters, e.g. "Sport games vs Patrick".
export function filteredNoun(noun, oilFilter, oppName) {
  const oil = oilFilter && oilFilter !== 'all' ? `${oilLabel(oilFilter)} ` : ''
  return `${oil}${noun}${oppName ? ` vs ${oppName}` : ''}`
}
