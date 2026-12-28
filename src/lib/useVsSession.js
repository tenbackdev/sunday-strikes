import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from './supabase'
import { enrichVsMatches } from './useVsMatches'
import { LOAD_WINDOW, currentSession } from './vsSession'

const REFRESH_MS = 60 * 1000
const FLASH_MS = 3500

const seenKey = userId => `ss_vs_pill_seen_${userId}`

function loadSeen(userId) {
  try { return JSON.parse(localStorage.getItem(seenKey(userId))) ?? [] } catch { return [] }
}

// Keeps the current VS session up to date for the tracker pill: on load, after an upload
// (refreshKey), when an opponent posts (realtime), and on a one-minute refresh while the
// app is visible, which also covers realtime being unavailable and the 24h expiry.
export function useVsSession(userId, refreshKey) {
  const [state, setState] = useState({ session: [], now: 0 })
  const [flashId, setFlashId] = useState(null)
  const [seen, setSeen] = useState(() => loadSeen(userId))
  const knownIds = useRef(null)
  const latestLoad = useRef(0)

  const load = useCallback(async () => {
    const loadId = ++latestLoad.current
    const now = Date.now()
    const { data: rows, error } = await supabase
      .from('vs_matches')
      .select('id, submitter_id, opponent_id, submitter_game_id, opponent_game_id, played_at')
      .or(`submitter_id.eq.${userId},opponent_id.eq.${userId}`)
      .gte('played_at', new Date(now - LOAD_WINDOW).toISOString())
      .order('played_at')
    if (error) { console.error('Failed to load the VS session:', error); return }
    const { data: matches, error: enrichErr } = await enrichVsMatches(rows, userId)
    // On failure keep showing the last good standings; drop responses a newer load overtook
    if (enrichErr || loadId !== latestLoad.current) return

    const session = currentSession(matches, now)
    const fresh = knownIds.current ? session.filter(m => !knownIds.current.has(m.id)) : []
    knownIds.current = new Set(matches.map(m => m.id))
    setState({ session, now })
    if (fresh.length) setFlashId(fresh.at(-1).id)
  }, [userId])

  useEffect(() => { load() }, [load, refreshKey])

  useEffect(() => {
    const loads = latestLoad
    const refreshIfVisible = () => { if (document.visibilityState === 'visible') load() }
    const interval = setInterval(refreshIfVisible, REFRESH_MS)
    document.addEventListener('visibilitychange', refreshIfVisible)
    const channel = supabase
      .channel(`vs-session-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'vs_matches', filter: `opponent_id=eq.${userId}` }, load)
      .subscribe()
    return () => {
      loads.current++ // discard any load still in flight
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshIfVisible)
      supabase.removeChannel(channel)
    }
  }, [load, userId])

  useEffect(() => {
    if (!flashId) return
    const timer = setTimeout(() => setFlashId(null), FLASH_MS)
    return () => clearTimeout(timer)
  }, [flashId])

  const markSeen = useCallback(() => {
    const ids = state.session.map(m => m.id)
    setSeen(ids)
    try { localStorage.setItem(seenKey(userId), JSON.stringify(ids)) } catch { /* storage unavailable */ }
  }, [state.session, userId])

  const hasUnseen = state.session.some(m => m.submitter_id !== userId && !seen.includes(m.id))

  return { ...state, flashId, hasUnseen, markSeen }
}
