// VS session — the current run of VS games behind the floating tracker pill.
// Pure derivations over enriched vs_matches rows (see enrichVsMatches).
import { computeStats } from './parseGame'
import { firstBalls } from './frameAnalytics'

const HOUR = 60 * 60 * 1000
export const PILL_WINDOW = 24 * HOUR  // pill shows while the latest VS game is newer than this
export const LOAD_WINDOW = 48 * HOUR  // load further back so a long session comes back whole
const SESSION_GAP = 3 * HOUR
const LIVE_WINDOW = HOUR

const at = m => +new Date(m.played_at)
const sum = (list, key) => list.reduce((t, x) => t + x[key], 0)

// The latest game plus every earlier one chained by gaps of at most SESSION_GAP, so a
// night that runs past midnight stays whole and last week's games never leak in.
// Returned oldest first; empty when there's no VS game in the last 24 hours.
export function currentSession(matches, now) {
  const chrono = matches
    .filter(m => m.myGame && m.theirGame && at(m) <= now + HOUR) // ignore mistyped future dates
    .sort((a, b) => at(a) - at(b))
  if (!chrono.length || now - at(chrono.at(-1)) > PILL_WINDOW) return []
  let i = chrono.length - 1
  while (i > 0 && at(chrono[i]) - at(chrono[i - 1]) <= SESSION_GAP) i--
  return chrono.slice(i)
}

// Pin margin from the user's side.
export const margin = m => m.myGame.total_score - m.theirGame.total_score

// Session split by opponent, most recently played first.
export function sessionStandings(session) {
  const by = new Map()
  session.forEach((m, order) => {
    const id = m.opponentProfile.id
    if (!by.has(id)) by.set(id, { id, profile: m.opponentProfile, w: 0, l: 0, t: 0, diff: 0, games: [] })
    const s = by.get(id)
    if (m.result === 'W') s.w++; else if (m.result === 'L') s.l++; else s.t++
    s.diff += margin(m)
    s.games.push(m)
    s.order = order
  })
  return [...by.values()].sort((a, b) => b.order - a.order)
}

export function sessionTotals(games) {
  const scores = games.map(g => g.total_score)
  const stats = games.map(g => computeStats(g.frames ?? []))
  const balls = games.flatMap(g => firstBalls(g.frames))
  const total = scores.reduce((t, v) => t + v, 0)
  return {
    scores, total,
    games: games.length,
    avg: Math.round(total / games.length),
    high: Math.max(...scores),
    low: Math.min(...scores),
    firstBall: balls.length ? Math.round(balls.reduce((t, v) => t + v, 0) / balls.length * 10) / 10 : 0,
    strikes: sum(stats, 'strikes'),
    spares: sum(stats, 'spares'),
    opens: sum(stats, 'opens'),
    splits: sum(stats, 'splits'),
    conv: sum(stats, 'conv'),
    // First balls only: a second-ball '-' is usually a missed spare, not a gutter
    gutters: balls.filter(b => b === 0).length,
  }
}

export const recordText = s => `${s.w}–${s.l}${s.t ? `–${s.t}` : ''}`
export const isLive = (session, now) => session.length > 0 && now - at(session.at(-1)) < LIVE_WINDOW
export const canContinue = (session, now) => session.length > 0 && now - at(session.at(-1)) <= SESSION_GAP

export function sessionLabel(session, now) {
  const start = new Date(session[0].played_at)
  if (start.toDateString() !== new Date(now).toDateString()) {
    return `${start.toLocaleDateString([], { weekday: 'long' })}'s session`
  }
  return new Date(session.at(-1).played_at).getHours() >= 17 ? 'Tonight' : 'Today'
}
