// Time range — one setting shared by every filtered page, set from the header filters.

export const TIME_FILTERS = [
  { key: 'all',     label: 'All time' },
  { key: 'year',    label: 'This year' },
  { key: '3mo',     label: '3 months' },
  { key: '30d',     label: '30 days' },
  { key: 'session', label: 'Session', long: 'Last session' },
]

const FILTER_KEY = 'ss_time_filter'

export function loadTimeFilter() {
  try {
    const v = localStorage.getItem(FILTER_KEY)
    return TIME_FILTERS.some(f => f.key === v) ? v : 'all'
  } catch {
    return 'all'
  }
}

export function saveTimeFilter(value) {
  try { localStorage.setItem(FILTER_KEY, value) } catch { /* storage unavailable */ }
}

export function timeLabel(timeFilter) {
  const f = TIME_FILTERS.find(f => f.key === timeFilter)
  return f?.long ?? f?.label ?? ''
}

// How the range reads at the end of a sentence: "No games in the last 30 days"
export function timePhrase(timeFilter) {
  if (timeFilter === 'year') return 'this year'
  if (timeFilter === '3mo') return 'in the last 3 months'
  if (timeFilter === '30d') return 'in the last 30 days'
  return 'yet'
}

// "Last session" is the local day of the most recent game that matches the other filters.
// Returns [start, end) for that day, or null when there is no game to anchor on.
function sessionBounds(latestIso) {
  if (!latestIso) return null
  const d = new Date(latestIso)
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  return [start, end]
}

// Newest played_at among already-loaded rows, for the session filter.
export function latestPlayedAt(rows) {
  let latest = null
  for (const r of rows) if (r.played_at && (!latest || r.played_at > latest)) latest = r.played_at
  return latest
}

// Newest played_at for a Supabase `games` query, for the session filter.
export async function fetchLatestPlayedAt(query) {
  const { data } = await query.order('played_at', { ascending: false }).limit(1)
  return data?.[0]?.played_at ?? null
}

// Client-side equivalent for already-loaded rows (VS matches).
export function inTimeRange(isoStr, timeFilter, latestIso = null) {
  const d = new Date(isoStr)
  const now = new Date()
  if (timeFilter === 'year') return d.getFullYear() === now.getFullYear()
  if (timeFilter === '3mo') return d >= new Date(now - 90 * 86400000)
  if (timeFilter === '30d') return d >= new Date(now - 30 * 86400000)
  if (timeFilter === 'session') {
    const bounds = sessionBounds(latestIso)
    return !!bounds && d >= bounds[0] && d < bounds[1]
  }
  return true
}

// Narrow a Supabase `games` query to the time range. 'session' needs the newest played_at.
export function applyTimeFilter(query, timeFilter, latestIso = null) {
  const now = new Date()
  if (timeFilter === 'year') return query.gte('played_at', new Date(now.getFullYear(), 0, 1).toISOString())
  if (timeFilter === '3mo') return query.gte('played_at', new Date(now - 90 * 86400000).toISOString())
  if (timeFilter === '30d') return query.gte('played_at', new Date(now - 30 * 86400000).toISOString())
  if (timeFilter === 'session') {
    const bounds = sessionBounds(latestIso)
    // No games match the other filters, so the result is empty either way
    if (!bounds) return query
    return query.gte('played_at', bounds[0].toISOString()).lt('played_at', bounds[1].toISOString())
  }
  return query
}
