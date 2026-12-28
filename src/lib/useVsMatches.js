import { useState, useEffect, useCallback } from 'react'
import { supabase } from './supabase'
import { fetchAllRows, fetchByIds } from './fetchAll'

// Joins profiles + games onto vs_matches rows and adds myGame/theirGame/opponentProfile/result
// from the user's side. Returns { data, error }; data is null on failure.
export async function enrichVsMatches(matchRows, userId) {
  if (matchRows.length === 0) return { data: [], error: null }

  const allUserIds = [...new Set(matchRows.flatMap(m => [m.submitter_id, m.opponent_id]))]
  const allGameIds = matchRows.flatMap(m => [m.submitter_game_id, m.opponent_game_id])

  const [profilesRes, gamesRes] = await Promise.all([
    fetchByIds('profiles', 'id, display_name, email, avatar_color', allUserIds),
    fetchByIds('games', 'id, user_id, total_score, frames, oil_type', allGameIds),
  ])

  // Without the games every score would read as 0 and each match as a tie.
  const loadErr = profilesRes.error || gamesRes.error
  if (loadErr) return { data: null, error: loadErr }

  const profileMap = Object.fromEntries((profilesRes.data || []).map(p => [p.id, p]))
  const gameMap = Object.fromEntries((gamesRes.data || []).map(g => [g.id, g]))

  const data = matchRows.map(m => {
    const iAmSubmitter = m.submitter_id === userId
    const myGame = gameMap[iAmSubmitter ? m.submitter_game_id : m.opponent_game_id]
    const theirGame = gameMap[iAmSubmitter ? m.opponent_game_id : m.submitter_game_id]
    const opponentId = iAmSubmitter ? m.opponent_id : m.submitter_id
    const opponentProfile = profileMap[opponentId] ?? { id: opponentId }
    const myScore = myGame?.total_score ?? 0
    const theirScore = theirGame?.total_score ?? 0
    const result = myScore > theirScore ? 'W' : myScore < theirScore ? 'L' : 'T'
    return { ...m, myGame, theirGame, opponentProfile, result }
  })
  return { data, error: null }
}

// Loads every vs_matches row involving the session user, joins profiles + games,
// and enriches each match with myGame/theirGame/opponentProfile/result.
export function useVsMatches(session) {
  const [matches, setMatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const userId = session.user.id
    const { data: matchRows, error: matchErr } = await fetchAllRows(() => supabase
      .from('vs_matches')
      .select('id, submitter_id, opponent_id, submitter_game_id, opponent_game_id, played_at')
      .or(`submitter_id.eq.${userId},opponent_id.eq.${userId}`)
      .order('played_at', { ascending: false }))

    if (matchErr) { setError(matchErr); setMatches([]); setLoading(false); return }

    const { data: enriched, error: enrichErr } = await enrichVsMatches(matchRows, userId)
    if (enrichErr) { setError(enrichErr); setMatches([]); setLoading(false); return }

    setMatches(enriched)
    setLoading(false)
  }, [session.user.id])

  useEffect(() => { load() }, [load])

  return { matches, loading, error, reload: load }
}
