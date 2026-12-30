// Time range — one setting shared by every filtered page, set from the header filters.

export const TIME_FILTERS = [
  { key: 'all',  label: 'All time' },
  { key: 'year', label: 'This year' },
  { key: '3mo',  label: '3 months' },
  { key: '30d',  label: '30 days' },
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
  return TIME_FILTERS.find(f => f.key === timeFilter)?.label ?? ''
}

// Client-side equivalent for already-loaded rows (VS matches).
export function inTimeRange(isoStr, timeFilter) {
  const d = new Date(isoStr)
  const now = new Date()
  if (timeFilter === 'year') return d.getFullYear() === now.getFullYear()
  if (timeFilter === '3mo') return d >= new Date(now - 90 * 86400000)
  if (timeFilter === '30d') return d >= new Date(now - 30 * 86400000)
  return true
}

// Narrow a Supabase `games` query to the time range.
export function applyTimeFilter(query, timeFilter) {
  const now = new Date()
  if (timeFilter === 'year') return query.gte('played_at', new Date(now.getFullYear(), 0, 1).toISOString())
  if (timeFilter === '3mo') return query.gte('played_at', new Date(now - 90 * 86400000).toISOString())
  if (timeFilter === '30d') return query.gte('played_at', new Date(now - 30 * 86400000).toISOString())
  return query
}
