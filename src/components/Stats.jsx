import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { computeStats, computeLeaveMetrics, countRacks } from '../lib/parseGame'
import { applyOilFilter } from '../lib/oilType'
import { applyOpponentFilter, filteredNoun } from '../lib/opponentFilter'
import { fetchAllRows } from '../lib/fetchAll'
import { AMBER, getScoreBuckets, bucketAxisProps, normalizeBucketSize, MIN_TREND_SAMPLE, getChartColors, toLocalDateStr } from '../lib/chartFormat'
import { LegendDot, ChartCard, Ribbon } from '../lib/chartUtils'
import { useIsDesktop } from '../lib/useMediaQuery'
import {
  firstBalls, scoreSummary, personalRecords, sessionOrderAvgs, activityByDay, monthlyBreakdown,
  strikeCarry, perFrameRates, frameOutcomeMix, rollingStrikeAndFirstBall, opensDistribution, scoreComposition,
} from '../lib/frameAnalytics'
import {
  PersonalRecordsCard, SessionOrderCard, ActivityHeatmap, MonthlyTableCard,
  FrameRateCard, FrameOutcomeMixCard, RollingLineCard,
  OpensDistCard, OpportunityCostCard, LeaveTableCard,
  ScoreCompositionCard, PointsPerFrameCard,
} from './stats/StatsDesktopCards'
import {
  ComposedChart, BarChart,
  Area, Line, Bar, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'

const TIME_FILTERS = [
  { key: 'all',  label: 'All Time' },
  { key: 'year', label: 'This Year' },
  { key: '3mo',  label: '3 Months' },
  { key: '30d',  label: '30 Days' },
]

const SPARE_LEAVE_FILTERS = [
  { key: 'all',      label: 'All' },
  { key: 'split',    label: 'Split' },
  { key: 'nonsplit', label: 'Non-Split' },
]

const LEAVE_TABLE_TITLES = { all: 'All leaves', split: 'Splits only', nonsplit: 'Non-splits only' }

const STAT_TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'strikes',  label: 'Strikes' },
  { key: 'spares',   label: 'Spares' },
  { key: 'pins',     label: 'Pins' },
]

const FIXED_H = 56

function fmtDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function fmtDateLong(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
}

function RangeBandTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>{fmtDateLong(d.date)}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
        <span style={{ color: 'var(--sub)' }}>High <span style={{ color: 'var(--text)', fontWeight: 700 }}>{d.high}</span></span>
        <span style={{ color: 'var(--sub)' }}>Avg  <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{d.avg}</span></span>
        <span style={{ color: 'var(--sub)' }}>Low  <span style={{ color: 'var(--text)', fontWeight: 700 }}>{d.low}</span></span>
      </div>
    </div>
  )
}

function RollingTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const score   = payload.find(p => p.dataKey === 'score')?.value
  const rolling = payload.find(p => p.dataKey === 'rolling')?.value
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--sub)', fontSize: 10, marginBottom: 4 }}>GAME {label}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
        <span style={{ color: 'var(--sub)' }}>Score <span style={{ color: 'var(--text)', fontWeight: 700 }}>{score}</span></span>
        <span style={{ color: 'var(--sub)' }}>10-game avg <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{rolling}</span></span>
      </div>
    </div>
  )
}

function DistributionTooltip({ active, payload, label, bucketSize }) {
  if (!active || !payload?.length) return null
  const count = payload[0]?.value
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--text)', fontWeight: 700 }}>{count} {count === 1 ? 'game' : 'games'}</div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--sub)', fontSize: 10 }}>
        {label === '300' ? 'Perfect game' : label === '< 100' ? 'Under 100' : `${label}–${Number(label) + bucketSize - 1}`}
      </div>
    </div>
  )
}

function CountTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const count = payload[0]?.value
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--text)', fontWeight: 700 }}>{count} {count === 1 ? 'game' : 'games'}</div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--sub)', fontSize: 10 }}>{label} strikes</div>
    </div>
  )
}

function FirstBallTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  const isStrike = label === '10 (X)'
  const cumLabel = isStrike ? 'Strikes' : label === '0–5' ? 'All first balls' : `${label}+ pins`
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--text)', fontWeight: 700 }}>{d.count} {d.count === 1 ? 'frame' : 'frames'}</div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--sub)', fontSize: 10 }}>{isStrike ? 'strike on first ball' : `${label} pins on first ball`}</div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--sub)', fontSize: 11, marginTop: 4 }}>
        {cumLabel} <span style={{ color: '#4A7FA5', fontWeight: 700 }}>{d.cumPct}%</span>
      </div>
    </div>
  )
}

function extractStreaks(frames) {
  const isStrike = []
  for (const frame of frames) {
    if (frame.frame !== 10) {
      isStrike.push(frame.balls[0] === 'X')
    } else {
      const [b1, b2, b3] = frame.balls
      isStrike.push(b1 === 'X')
      if (b1 === 'X') {
        isStrike.push(b2 === 'X')
        if (b2 === 'X') isStrike.push(b3 === 'X')
      }
    }
  }
  const streaks = []
  let run = 0
  for (const s of isStrike) {
    if (s) { run++ }
    else { if (run > 0) streaks.push(run); run = 0 }
  }
  if (run > 0) streaks.push(run)
  return streaks
}

const STREAK_NAMES = ['', 'Single', 'Double', 'Turkey', '4-Bagger', '5-Bagger', '6-Bagger', '7-Bagger', '8-Bagger', '9-Bagger', '10-Bagger', '11-Bagger', 'Perfect (12)']

function StrikeRangeBandTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>{fmtDateLong(d.date)}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
        <span style={{ color: 'var(--sub)' }}>High <span style={{ color: 'var(--text)', fontWeight: 700 }}>{d.high}</span></span>
        <span style={{ color: 'var(--sub)' }}>Avg  <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{d.avg}</span></span>
        <span style={{ color: 'var(--sub)' }}>Low  <span style={{ color: 'var(--text)', fontWeight: 700 }}>{d.low}</span></span>
      </div>
    </div>
  )
}

function StreakTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const count = payload[0]?.value
  const idx = Number(label)
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--text)', fontWeight: 700 }}>{count} {count === 1 ? 'time' : 'times'}</div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--sub)', fontSize: 10 }}>{STREAK_NAMES[idx] ?? `${idx}-Bagger`}</div>
    </div>
  )
}

function RunTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const count = payload[0]?.value
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--text)', fontWeight: 700 }}>{count} {count === 1 ? 'game' : 'games'}</div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", color: 'var(--sub)', fontSize: 10 }}>
        {label === '0' ? 'no opening strike' : label === '12' ? 'perfect game opener' : `opened with ${label} in a row`}
      </div>
    </div>
  )
}

function LeaveComboTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const count    = payload.find(p => p.dataKey === 'count')?.value
  const convRate = payload.find(p => p.dataKey === 'convRate')?.value
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--text)', fontSize: 10, marginBottom: 4 }}>{label} PIN{label === '1' ? '' : 'S'} LEFT</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
        <span style={{ color: 'var(--sub)' }}>Attempts <span style={{ color: 'var(--text)', fontWeight: 700 }}>{count}</span></span>
        {convRate != null && <span style={{ color: 'var(--sub)' }}>Converted <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{convRate}%</span></span>}
        {convRate == null && <span style={{ color: 'var(--sub)' }}>Converted <span style={{ color: 'var(--sub)', fontWeight: 700 }}>—</span></span>}
      </div>
    </div>
  )
}

function RollingConvTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const overall   = payload.find(p => p.dataKey === 'overall')?.value
  const singlePin = payload.find(p => p.dataKey === 'singlePin')?.value
  const multiPin  = payload.find(p => p.dataKey === 'multiPin')?.value
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--sub)', fontSize: 10, marginBottom: 4 }}>GAME {label}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
        {overall   != null && <span style={{ color: 'var(--sub)' }}>Overall   <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{overall}%</span></span>}
        {singlePin != null && <span style={{ color: 'var(--sub)' }}>1-pin     <span style={{ color: 'var(--text)', fontWeight: 700 }}>{singlePin}%</span></span>}
        {multiPin  != null && <span style={{ color: 'var(--sub)' }}>Multi-pin <span style={{ color: '#4A7FA5', fontWeight: 700 }}>{multiPin}%</span></span>}
      </div>
    </div>
  )
}

function RollingSplitTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const rate         = payload.find(p => p.dataKey === 'splitConvRate')?.value
  const windowSplits = payload.find(p => p.dataKey === 'windowSplits')?.value
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: 'var(--sub)', fontSize: 10, marginBottom: 4 }}>GAME {label}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
        {rate != null
          ? <span style={{ color: 'var(--sub)' }}>Split conv <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{rate}%</span></span>
          : <span style={{ color: 'var(--sub)' }}>No splits in window</span>}
        {windowSplits > 0 && <span style={{ color: 'var(--sub)' }}>Splits (window) <span style={{ color: 'var(--text)', fontWeight: 700 }}>{windowSplits}</span></span>}
      </div>
    </div>
  )
}


function EmptyState({ oilFilter, opponentName }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl py-16 mt-6" style={{ border: '2px dashed var(--border)' }}>
      <p className="text-sm font-medium" style={{ color: 'var(--sub)' }}>No {filteredNoun('games', oilFilter, opponentName)} in this period</p>
      <p className="mt-1 text-xs" style={{ color: 'color-mix(in srgb, var(--sub) 60%, transparent)' }}>Try a wider time range</p>
    </div>
  )
}

export default function Stats({ session, oilFilter, opponentFilter, opponentName, theme, bucketSize: bucketSizeProp }) {
  const bucketSize = normalizeBucketSize(bucketSizeProp)
  const [timeFilter, setTimeFilter] = useState(() => localStorage.getItem('ss_stats_time_filter') ?? localStorage.getItem('ss_trends_time_filter') ?? 'all')
  const [statsTab,   setStatsTab]   = useState('overview')
  const [games, setGames]           = useState([])
  const [isLoading, setIsLoading]   = useState(true)
  const [streakMode, setStreakMode]  = useState('inclusive')
  const [spareLeaveFilter, setSpareLeaveFilter] = useState('all')
  const isDesktop = useIsDesktop()

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const colors = useMemo(() => getChartColors(), [theme])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setIsLoading(true)
      const now = new Date()
      const { data } = await fetchAllRows(() => {
        let q = applyOpponentFilter(applyOilFilter(supabase.from('games').select('*').eq('user_id', session.user.id), oilFilter), opponentFilter).order('played_at', { ascending: false })
        if (timeFilter === 'year') q = q.gte('played_at', new Date(now.getFullYear(), 0, 1).toISOString())
        else if (timeFilter === '3mo') q = q.gte('played_at', new Date(now - 90 * 86400000).toISOString())
        else if (timeFilter === '30d') q = q.gte('played_at', new Date(now - 30 * 86400000).toISOString())
        return q
      })
      if (!cancelled) {
        setGames(data ?? [])
        setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [timeFilter, oilFilter, opponentFilter, session.user.id])

  function changeTimeFilter(key) {
    setTimeFilter(key)
    localStorage.setItem('ss_stats_time_filter', key)
  }

  // ── Overview derived data ─────────────────────────────────────────────────────

  const overviewRibbon = useMemo(() => {
    if (!games.length) return null
    const scores = games.map(g => g.total_score ?? 0)
    const perfectCount = games.filter(g => g.total_score === 300).length
    return [
      { label: 'GAMES',   value: games.length },
      { label: 'AVG',     value: Math.round(scores.reduce((s, v) => s + v, 0) / scores.length) },
      { label: 'BEST',    value: Math.max(...scores), amber: Math.max(...scores) === 300, badge: perfectCount > 1 ? perfectCount : null },
      { label: 'STRIKES', value: games.reduce((s, g) => s + computeStats(g.frames ?? []).strikes, 0) },
    ]
  }, [games])

  const byDay = useMemo(() => {
    const map = {}
    for (const g of games) {
      const day = toLocalDateStr(g.played_at)
      if (!map[day]) map[day] = []
      map[day].push(g.total_score ?? 0)
    }
    return Object.entries(map)
      .map(([date, scores]) => {
        const high = Math.max(...scores)
        const low  = Math.min(...scores)
        return { date, high, low, avg: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length), bandWidth: high - low }
      })
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [games])

  const rollingData = useMemo(() => {
    const N = 10
    const sorted = [...games].reverse()
    return sorted.map((g, i) => {
      const window = sorted.slice(Math.max(0, i - N + 1), i + 1)
      return {
        index:   i + 1,
        score:   g.total_score ?? 0,
        rolling: Math.round(window.reduce((s, x) => s + (x.total_score ?? 0), 0) / window.length),
      }
    })
  }, [games])

  // Fixed bucket set (width from user settings) — no gaps even if a range has zero games
  const distribution = useMemo(() => {
    const DIST_BUCKETS = getScoreBuckets(bucketSize)
    if (!games.length) return DIST_BUCKETS.map(b => ({ label: b.label, count: 0, isPerfect: b.isPerfect, isMax: false }))
    const scores = games.map(g => g.total_score ?? 0)
    const result = DIST_BUCKETS.map(b => ({
      label: b.label,
      count: scores.filter(b.test).length,
      isPerfect: b.isPerfect,
    }))
    const peak = Math.max(...result.map(r => r.count))
    return result.map(r => ({ ...r, isMax: peak > 0 && r.count === peak }))
  }, [games, bucketSize])

  // ── Strikes derived data ──────────────────────────────────────────────────────

  const strikesData = useMemo(() => {
    if (!games.length) return null
    const allStats = games.map(g => computeStats(g.frames ?? []))
    const totalRacks = games.reduce((s, g) => s + countRacks(g.frames ?? []), 0)

    const allStreaks = []
    for (let i = 0; i < games.length; i++) {
      allStreaks.push(...extractStreaks(games[i].frames ?? []))
    }

    // Best consecutive strike run spanning game boundaries (chronological order)
    const sorted = [...games].sort((a, b) => a.played_at.localeCompare(b.played_at))
    let bestCrossGameRun = 0
    let crossRun = 0
    for (const g of sorted) {
      for (const frame of g.frames ?? []) {
        if (frame.frame !== 10) {
          if (frame.balls[0] === 'X') { crossRun++; if (crossRun > bestCrossGameRun) bestCrossGameRun = crossRun }
          else crossRun = 0
        } else {
          const [b1, b2, b3] = frame.balls ?? []
          if (b1 === 'X') {
            crossRun++; if (crossRun > bestCrossGameRun) bestCrossGameRun = crossRun
            if (b2 === 'X') {
              crossRun++; if (crossRun > bestCrossGameRun) bestCrossGameRun = crossRun
              if (b3 === 'X') { crossRun++; if (crossRun > bestCrossGameRun) bestCrossGameRun = crossRun }
              else crossRun = 0
            } else crossRun = 0
          } else crossRun = 0
        }
      }
    }

    // 10th frame strikes avg per game (0–3)
    let tenthStrikes = 0
    for (const g of games) {
      const f10 = (g.frames ?? []).find(f => f.frame === 10)
      if (!f10) continue
      const [b1, b2, b3] = f10.balls ?? []
      if (b1 === 'X') {
        tenthStrikes++
        if (b2 === 'X') { tenthStrikes++; if (b3 === 'X') tenthStrikes++ }
      } else if (b2 === '/' && b3 === 'X') {
        tenthStrikes++
      }
    }
    const tenthFrameAvg = (tenthStrikes / games.length).toFixed(2)

    const totalStrikes = allStats.reduce((s, x) => s + x.strikes, 0)
    const strikeRate = totalRacks > 0 ? Math.round((totalStrikes / totalRacks) * 100) : 0

    // Strikes-per-game distribution (0–12 possible)
    const strikeCounts = allStats.map(s => s.strikes)
    const strikeDist = Array.from({ length: 13 }, (_, i) => ({
      label: String(i),
      count: strikeCounts.filter(c => c === i).length,
    }))
    const peakStrikeDist = Math.max(...strikeDist.map(d => d.count))

    // Streak distribution (1–12) — two counting modes
    const countsA = Array(13).fill(0)
    const countsB = Array(13).fill(0)
    for (const len of allStreaks) {
      if (len < 1 || len > 12) continue
      countsB[len]++
      for (let k = 1; k <= len; k++) countsA[k]++
    }
    const streakDist = Array.from({ length: 12 }, (_, i) => ({
      label: String(i + 1),
      countA: countsA[i + 1],
      countB: countsB[i + 1],
    }))

    // Opening run distribution (0–12)
    const runDist = Array.from({ length: 13 }, (_, i) => ({
      label: String(i),
      count: allStats.filter(s => s.initialRun === i).length,
    }))
    const peakRunDist = Math.max(...runDist.map(d => d.count))

    // Strikes per session — high / avg / low by day
    const dayMap = {}
    for (let i = 0; i < games.length; i++) {
      const day = toLocalDateStr(games[i].played_at)
      if (!dayMap[day]) dayMap[day] = []
      dayMap[day].push(allStats[i].strikes)
    }
    const strikesByDay = Object.entries(dayMap)
      .map(([date, vals]) => {
        const high = Math.max(...vals)
        const low  = Math.min(...vals)
        return { date, high, low, avg: parseFloat((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)), bandWidth: high - low }
      })
      .sort((a, b) => a.date.localeCompare(b.date))

    return {
      ribbon: [
        { label: 'STRIKE %',    value: `${strikeRate}%` },
        { label: 'AVG / GAME',  value: (totalStrikes / games.length).toFixed(1) },
        { label: 'BEST STREAK', value: bestCrossGameRun },
        { label: '10TH FRAME',  value: tenthFrameAvg },
      ],
      strikeDist: strikeDist.map(d => ({ ...d, isMax: peakStrikeDist > 0 && d.count === peakStrikeDist })),
      streakDist,
      runDist: runDist.map(d => ({ ...d, isMax: peakRunDist > 0 && d.count === peakRunDist })),
      strikesByDay,
    }
  }, [games])

  // ── Spares derived data ───────────────────────────────────────────────────────

  const sparesData = useMemo(() => {
    if (!games.length) return null
    const allStats = games.map(g => computeStats(g.frames ?? []))

    // Career first-ball average (pre-pass) — used as proxy for the unthrown fill ball
    // when frame 10's first rack is open
    let fbTotal = 0, fbCount = 0
    for (const g of games) {
      for (const f of g.frames ?? []) {
        if (f.balls?.[0] !== 'X') {
          const p = f.balls?.[0] === '-' ? 0 : parseInt(f.balls?.[0], 10) || 0
          fbTotal += p; fbCount++
        }
      }
    }
    const careerAvgFB = fbCount > 0 ? fbTotal / fbCount : 7

    // Per-game leave metrics (indexed parallel to games[]) — unfiltered, drives the
    // ribbon's SINGLE-PIN %/MULTI-PIN % and the rolling conversion chart below.
    const perGameLeave = games.map(g => computeLeaveMetrics(g.frames ?? [], careerAvgFB))
    // Same, but respecting the all/split/non-split toggle — drives only the leave-count
    // distribution chart, so the filter's blast radius stays scoped to that one chart.
    const perGameLeaveFiltered = spareLeaveFilter === 'all'
      ? perGameLeave
      : games.map(g => computeLeaveMetrics(g.frames ?? [], careerAvgFB, spareLeaveFilter))

    // Aggregate leave metrics across all games
    let singleAttempts = 0, singleConv = 0, multiAttempts = 0, multiConv = 0
    for (const lm of perGameLeave) {
      singleAttempts += lm.singleAttempts; singleConv += lm.singleConv
      multiAttempts  += lm.multiAttempts;  multiConv  += lm.multiConv
    }

    // Leave counts respecting the split filter — feeds Chart 1 only
    const aggrLeave = {}
    for (let i = 1; i <= 9; i++) aggrLeave[i] = { count: 0, converted: 0 }
    for (const lm of perGameLeaveFiltered) {
      for (let i = 1; i <= 9; i++) {
        aggrLeave[i].count     += lm.leaveCounts[i].count
        aggrLeave[i].converted += lm.leaveCounts[i].converted
      }
    }

    // Pins left on the lane per game (missed pins + forfeited spare bonus), all vs non-split
    let lostAll = 0, lostNonSplit = 0, hasEstimate = false
    for (let i = 0; i < games.length; i++) {
      lostAll += perGameLeave[i].missedPins
      hasEstimate ||= perGameLeave[i].hasEstimate
      lostNonSplit += computeLeaveMetrics(games[i].frames ?? [], careerAvgFB, 'nonsplit').missedPins
    }

    const totalSpares = allStats.reduce((s, x) => s + x.spares, 0)
    const totalOpens  = allStats.reduce((s, x) => s + x.opens,  0)
    const totalSplits = allStats.reduce((s, x) => s + x.splits, 0)
    const totalConv   = allStats.reduce((s, x) => s + x.conv,   0)
    const spareOpps   = totalSpares + totalOpens
    const convRate      = spareOpps > 0     ? Math.round((totalSpares / spareOpps)    * 100) : 0
    const splitConvRate = totalSplits > 0   ? Math.round((totalConv   / totalSplits)  * 100) : 0
    const singlePinRate = singleAttempts > 0 ? Math.round((singleConv  / singleAttempts) * 100) : 0
    const multiPinRate  = multiAttempts  > 0 ? Math.round((multiConv   / multiAttempts)  * 100) : 0

    // Chart 1 — Leave distribution + conversion combo (fixed buckets 1–9+)
    const leaveDist = Array.from({ length: 9 }, (_, i) => {
      const key = i + 1
      const { count, converted } = aggrLeave[key]
      return {
        label: key === 9 ? '9+' : String(key),
        count,
        convRate: count >= MIN_TREND_SAMPLE ? Math.round((converted / count) * 100) : null,
      }
    })

    // Chronological order (oldest first) for all time-series charts
    const sorted = [...games].reverse()
    const N = 10

    // Chart 2 — Rolling spare conversion: overall / single-pin / multi-pin
    const rollingConvData = sorted.map((_, i) => {
      const wStart = Math.max(0, i - N + 1)
      let wSp = 0, wOp = 0, wSA = 0, wSC = 0, wMA = 0, wMC = 0
      for (let wi = wStart; wi <= i; wi++) {
        const gi = games.length - 1 - wi
        wSp += allStats[gi].spares; wOp += allStats[gi].opens
        wSA += perGameLeave[gi].singleAttempts; wSC += perGameLeave[gi].singleConv
        wMA += perGameLeave[gi].multiAttempts;  wMC += perGameLeave[gi].multiConv
      }
      const wOpps = wSp + wOp
      return {
        index:     i + 1,
        overall:   wOpps >= MIN_TREND_SAMPLE ? Math.round((wSp / wOpps) * 100) : null,
        singlePin: wSA  >= MIN_TREND_SAMPLE  ? Math.round((wSC / wSA)   * 100) : null,
        multiPin:  wMA  >= MIN_TREND_SAMPLE  ? Math.round((wMC / wMA)   * 100) : null,
      }
    })

    // Chart 3 — Rolling split conversion rate + per-window split count
    const hasSplits = totalSplits > 0
    const rollingSplitData = sorted.map((_, i) => {
      const wStart = Math.max(0, i - N + 1)
      let wSplits = 0, wConv = 0
      for (let wi = wStart; wi <= i; wi++) {
        const wgi = games.length - 1 - wi
        wSplits += allStats[wgi].splits; wConv += allStats[wgi].conv
      }
      return {
        index:         i + 1,
        // Exempt from MIN_TREND_SAMPLE — splits are rare, so a 10-game window rarely has 10+
        splitConvRate: wSplits > 0 ? Math.round((wConv / wSplits) * 100) : null,
        windowSplits:  wSplits,
      }
    })

    return {
      ribbon: [
        { label: 'CONV RATE',    value: `${convRate}%` },
        { label: 'SINGLE-PIN %', value: `${singlePinRate}%` },
        { label: 'MULTI-PIN %',  value: `${multiPinRate}%` },
        { label: 'SPLIT CONV %', value: `${splitConvRate}%` },
      ],
      leaveDist,
      rollingConvData,
      rollingSplitData,
      hasSplits,
      leaveRows: Array.from({ length: 9 }, (_, i) => ({
        order: i + 1,
        label: i === 8 ? '9+' : String(i + 1),
        count: aggrLeave[i + 1].count,
        converted: aggrLeave[i + 1].converted,
      })),
      opportunity: {
        lostAll: lostAll / games.length,
        lostNonSplit: lostNonSplit / games.length,
        hasEstimate,
      },
    }
  }, [games, spareLeaveFilter])

  // ── Pins derived data ─────────────────────────────────────────────────────────

  const pinsData = useMemo(() => {
    if (!games.length) return null

    let totalFirstBallPins = 0
    let totalFirstBalls = 0
    // Use an array to guarantee order — object keys '6','7','8','9' are integer indices
    // and JS iterates them numerically first, pushing '0–5' after '9'.
    const FB_LABELS = ['0–5', '6', '7', '8', '9', '10 (X)']
    const firstBallCounts = [0, 0, 0, 0, 0, 0]

    const bucketPin = (pins) => {
      totalFirstBallPins += pins
      totalFirstBalls++
      if (pins === 10) firstBallCounts[5]++
      else if (pins === 9) firstBallCounts[4]++
      else if (pins === 8) firstBallCounts[3]++
      else if (pins === 7) firstBallCounts[2]++
      else if (pins === 6) firstBallCounts[1]++
      else firstBallCounts[0]++
    }

    // Every fresh rack's first ball — frames 1–9 ball 1, plus each new 10th-frame rack
    for (const g of games) {
      for (const p of firstBalls(g.frames ?? [])) bucketPin(p)
    }

    const totalPins  = games.reduce((s, g) => s + (g.total_score ?? 0), 0)
    const firstBallAvg = totalFirstBalls > 0 ? (totalFirstBallPins / totalFirstBalls).toFixed(1) : '0'

    // Best outcome first (strike → 0–5); cumPct = share of first balls at this count or better
    let cumulative = 0
    const firstBallDist = FB_LABELS.map((label, i) => ({ label, count: firstBallCounts[i] }))
      .reverse()
      .map(d => {
        cumulative += d.count
        return { ...d, cumPct: totalFirstBalls > 0 ? Math.round((cumulative / totalFirstBalls) * 1000) / 10 : 0 }
      })
    const peakFB = Math.max(...firstBallDist.map(d => d.count))

    return {
      ribbon: [
        { label: 'TOTAL PINS', value: totalPins.toLocaleString() },
        { label: 'AVG / GAME', value: games.length ? Math.round(totalPins / games.length) : 0 },
        { label: '1ST BALL AVG', value: firstBallAvg },
      ],
      firstBallDist: firstBallDist.map(d => ({ ...d, isMax: peakFB > 0 && d.count === peakFB })),
    }
  }, [games])

  // ── Desktop-only derived data (≥1024px), computed for the active tab only ────────

  const desktop = useMemo(() => {
    if (!isDesktop || !games.length) return null
    switch (statsTab) {
      case 'overview': {
        const summary = scoreSummary(games)
        return {
          ribbonExtra: [
            { label: 'LOW',     value: summary.low },
            { label: 'STD DEV', value: `±${summary.stdDev}` },
            { label: '200+',    value: `${summary.pct200}%` },
            { label: 'CLEAN',   value: summary.cleanGames },
            { label: 'SESSIONS', value: summary.sessions },
          ],
          records: personalRecords(games),
          sessionOrder: sessionOrderAvgs(games),
          activity: activityByDay(games),
          monthly: monthlyBreakdown(games),
        }
      }
      case 'strikes': {
        const carry = strikeCarry(games)
        return {
          ribbonExtra: [
            { label: 'X AFTER X',     value: carry.afterStrikePct != null ? `${carry.afterStrikePct}%` : '—' },
            { label: 'X AFTER NON-X', value: carry.afterNonStrikePct != null ? `${carry.afterNonStrikePct}%` : '—' },
            { label: 'TURKEYS',       value: carry.turkeys },
          ],
          perFrame: perFrameRates(games),
          mix: frameOutcomeMix(games),
          rolling: rollingStrikeAndFirstBall(games),
        }
      }
      case 'spares': {
        const opens = opensDistribution(games)
        return {
          perFrame: perFrameRates(games),
          opens,
          cleanPct: Math.round((opens[0].count / games.length) * 100),
        }
      }
      case 'pins': {
        const { composition, pointsPerFrame, bonusPerStrike, bonusPerSpare } = scoreComposition(games)
        const perFrame = perFrameRates(games)
        return {
          composition,
          bonusPerStrike,
          bonusPerSpare,
          pointsPerFrame: pointsPerFrame.map((p, i) => ({ ...p, firstBallAvg: perFrame[i].firstBallAvg })),
          rolling: rollingStrikeAndFirstBall(games),
        }
      }
      default: return null
    }
  }, [isDesktop, games, statsTab])

  const hasGames           = games.length > 0
  const bandTickInterval   = byDay.length > 20 ? Math.ceil(byDay.length / 10) - 1 : 'preserveStartEnd'

  return (
    <div style={{ marginTop: -24 }}>
      {/* ── Sticky filter header ── */}
      <div style={{ position: 'sticky', top: FIXED_H, zIndex: 18, background: 'var(--bg)', paddingTop: 8, paddingBottom: 12 }}>
        <div className="lg:flex lg:items-center lg:gap-3">
        {/* Time filter — top row (left on desktop) */}
        <div className="flex gap-1 rounded-xl p-1 mb-2 lg:mb-0 lg:w-[380px] lg:shrink-0" style={{ background: 'var(--elevated)', border: '1px solid var(--border)' }}>
          {TIME_FILTERS.map(f => (
            <button
              key={f.key}
              onClick={() => changeTimeFilter(f.key)}
              className="flex-1 rounded-lg py-1.5 text-xs font-medium"
              style={timeFilter === f.key ? {
                background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                color: 'var(--accent)',
                border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
              } : { color: 'var(--sub)', border: '1px solid transparent' }}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Category tabs — bottom row (right on desktop) */}
        <div className="flex gap-1 rounded-xl p-1 lg:flex-1" style={{ background: 'var(--elevated)', border: '1px solid var(--border)' }}>
          {STAT_TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setStatsTab(t.key)}
              className="flex-1 rounded-lg py-1.5 text-xs font-medium"
              style={statsTab === t.key ? {
                background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                color: 'var(--accent)',
                border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
              } : { color: 'var(--sub)', border: '1px solid transparent' }}
            >
              {t.label}
            </button>
          ))}
        </div>
        </div>
      </div>

      {/* ── Loading ── */}
      {isLoading && (
        <div className="flex justify-center py-16 text-sm" style={{ color: 'var(--sub)' }}>Loading…</div>
      )}

      {/* ── Overview tab ── */}
      {!isLoading && statsTab === 'overview' && (
        <>
          {!hasGames && <EmptyState oilFilter={oilFilter} opponentName={opponentName} />}
          {hasGames && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>

              {/* Ribbon */}
              {overviewRibbon && (
                <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden', background: 'var(--card)', boxShadow: '0 1px 2px rgba(60,40,15,0.05)' }}>
                  {(desktop?.ribbonExtra ? [...overviewRibbon.slice(0, 3), ...desktop.ribbonExtra, ...overviewRibbon.slice(3)] : overviewRibbon).map((r, i) => (
                    <div key={r.label} style={{ flex: 1, padding: '10px 0 11px', textAlign: 'center', borderLeft: i ? '1px solid var(--border)' : 'none' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, lineHeight: 1 }}>
                        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 22, letterSpacing: '-0.02em', color: r.amber ? AMBER : 'var(--text)' }}>
                          {r.value}
                        </span>
                        {r.badge && (
                          <span title={`${r.badge} perfect games logged`} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontFamily: "'JetBrains Mono', monospace", fontSize: 9.5, fontWeight: 700, color: AMBER, background: 'rgba(190,124,42,0.14)', border: '1px solid rgba(190,124,42,0.32)', borderRadius: 999, padding: '1px 5px 1px 4px' }}>
                            <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.9 6.3 6.9.7-5.1 4.6 1.4 6.8L12 17.8 5.9 20.4l1.4-6.8L2.2 9l6.9-.7z" /></svg>
                            {r.badge}
                          </span>
                        )}
                      </div>
                      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 8.5, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--sub)', marginTop: 4 }}>{r.label}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Chart A — Score Range Band (+ Personal Records beside it on desktop) */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
              <div className="min-w-0">
              <ChartCard title="SCORE RANGE — HIGH / AVG / LOW PER SESSION">
                <ResponsiveContainer width="100%" height={260}>
                  <ComposedChart data={byDay} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={fmtDate}
                      interval={bandTickInterval}
                      padding={{ left: 12, right: 12 }}
                      tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[dataMin => Math.max(0, dataMin - 10), 300]}
                      tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                      axisLine={false}
                      tickLine={false}
                      width={40}
                    />
                    <Tooltip content={<RangeBandTooltip />} />
                    <Area type="monotone" dataKey="low"       stackId="band" fill="transparent"   fillOpacity={1} stroke="none" isAnimationActive={false} />
                    <Area type="monotone" dataKey="bandWidth" stackId="band" fill={colors.accent} fillOpacity={0.14} stroke="none" isAnimationActive={false} />
                    <Line type="monotone" dataKey="high" stroke={colors.sub} strokeWidth={1}   strokeDasharray="4 2" dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="low"  stroke={colors.sub} strokeWidth={1}   strokeDasharray="4 2" dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="avg"  stroke={colors.accent} strokeWidth={2.5} dot={byDay.length === 1 ? { fill: colors.accent, r: 4, strokeWidth: 0 } : false} activeDot={{ r: 4, fill: colors.accent, strokeWidth: 0 }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartCard>
              </div>
              {desktop?.records && <PersonalRecordsCard records={desktop.records} />}
              </div>

              {/* Charts B + C — side by side on sm+, stacked on mobile; + session-order on desktop */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

                {/* Chart B — Rolling 10-Game Average */}
                <ChartCard title="ROLLING 10-GAME AVERAGE">
                  <ResponsiveContainer width="100%" height={200}>
                    <ComposedChart data={rollingData} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                      <XAxis
                        dataKey="index"
                        padding={{ left: 12, right: 12 }}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        domain={[dataMin => Math.max(0, dataMin - 10), 300]}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                      />
                      <Tooltip content={<RollingTooltip />} />
                      <Line type="monotone" dataKey="score"   stroke="none" dot={{ fill: colors.sub, r: 2.5, strokeWidth: 0, fillOpacity: 0.4 }} activeDot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="rolling" stroke={colors.accent} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: colors.accent, strokeWidth: 0 }} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </ChartCard>

                {/* Chart C — Score Distribution */}
                <ChartCard title="SCORE DISTRIBUTION">
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={distribution} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                      <XAxis
                        dataKey="label"
                        interval={0}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        {...bucketAxisProps(bucketSize)}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={30}
                      />
                      <Tooltip content={<DistributionTooltip bucketSize={bucketSize} />} />
                      <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                        {distribution.map((entry, i) => (
                          <Cell key={i} fill={colors.accent} fillOpacity={entry.isMax ? 1 : 0.35} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

                {desktop?.sessionOrder && <div className="lg:col-span-2 xl:col-span-1"><SessionOrderCard data={desktop.sessionOrder} colors={colors} /></div>}

              </div>

              {desktop?.activity && <ActivityHeatmap byDay={desktop.activity} colors={colors} />}
              {desktop?.monthly && <MonthlyTableCard rows={desktop.monthly} />}
            </div>
          )}
        </>
      )}

      {/* ── Strikes tab ── */}
      {!isLoading && statsTab === 'strikes' && (
        <>
          {!hasGames && <EmptyState oilFilter={oilFilter} opponentName={opponentName} />}
          {hasGames && strikesData && (() => {
            const sTickInterval = strikesData.strikesByDay.length > 20
              ? Math.ceil(strikesData.strikesByDay.length / 10) - 1
              : 'preserveStartEnd'
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>

                <Ribbon stats={desktop?.ribbonExtra ? [...strikesData.ribbon, ...desktop.ribbonExtra] : strikesData.ribbon} />

                {desktop?.mix && <FrameOutcomeMixCard data={desktop.mix} colors={colors} />}

                {/* Chart 1 — Strikes Per Session: High / Avg / Low (+ strike % by frame on desktop) */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
                <div className="min-w-0">
                <ChartCard title="STRIKES PER SESSION — HIGH / AVG / LOW">
                  <ResponsiveContainer width="100%" height={220}>
                    <ComposedChart data={strikesData.strikesByDay} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                      <XAxis
                        dataKey="date"
                        tickFormatter={fmtDate}
                        interval={sTickInterval}
                        padding={{ left: 12, right: 12 }}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 12]}
                        ticks={[0, 3, 6, 9, 12]}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={24}
                      />
                      <Tooltip content={<StrikeRangeBandTooltip />} />
                      <Area type="monotone" dataKey="low"       stackId="band" fill="transparent"   fillOpacity={1} stroke="none" isAnimationActive={false} />
                      <Area type="monotone" dataKey="bandWidth" stackId="band" fill={colors.accent} fillOpacity={0.14} stroke="none" isAnimationActive={false} />
                      <Line type="monotone" dataKey="high" stroke={colors.sub} strokeWidth={1} strokeDasharray="4 2" dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="low"  stroke={colors.sub} strokeWidth={1} strokeDasharray="4 2" dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="avg"  stroke={colors.accent} strokeWidth={2.5} dot={strikesData.strikesByDay.length === 1 ? { fill: colors.accent, r: 4, strokeWidth: 0 } : false} activeDot={{ r: 4, fill: colors.accent, strokeWidth: 0 }} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </ChartCard>
                </div>
                {desktop?.perFrame && (
                  <FrameRateCard title="STRIKE % BY FRAME" data={desktop.perFrame} dataKey="strikePct" kind="strike" colors={colors} />
                )}
                </div>

                {/* Charts 2 + 3 — side by side on sm+; + rolling strike % on desktop */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

                  {/* Chart 2 — Streak Distribution with A/B toggle */}
                  <ChartCard
                    title="STREAK DISTRIBUTION"
                    titleRight={
                      <div style={{ display: 'flex', gap: 4 }}>
                        {[['inclusive', 'CUMULATIVE'], ['exclusive', 'EXACT']].map(([mode, label]) => (
                          <button
                            key={mode}
                            onClick={() => setStreakMode(mode)}
                            style={streakMode === mode ? {
                              padding: '2px 7px', borderRadius: 6,
                              fontSize: 8, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: '0.05em',
                              background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                              color: 'var(--accent)',
                              border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
                              cursor: 'pointer',
                            } : {
                              padding: '2px 7px', borderRadius: 6,
                              fontSize: 8, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: '0.05em',
                              color: 'var(--sub)', border: '1px solid var(--border)',
                              background: 'transparent', cursor: 'pointer',
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    }
                  >
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={strikesData.streakDist} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                        <XAxis
                          dataKey="label"
                          interval={0}
                          tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                          axisLine={false}
                          tickLine={false}
                          width={30}
                        />
                        <Tooltip content={<StreakTooltip />} />
                        <Bar dataKey={streakMode === 'inclusive' ? 'countA' : 'countB'} radius={[3, 3, 0, 0]} isAnimationActive={false} fill={colors.accent} fillOpacity={0.6} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>

                  {/* Chart 3 — Opening Run Distribution */}
                  <ChartCard title="OPENING RUN — STRIKES FROM FRAME 1">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={strikesData.runDist} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                        <XAxis
                          dataKey="label"
                          interval={0}
                          tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                          axisLine={false}
                          tickLine={false}
                          width={30}
                        />
                        <Tooltip content={<RunTooltip />} />
                        <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                          {strikesData.runDist.map((entry, i) => (
                            <Cell key={i} fill={colors.accent} fillOpacity={entry.isMax ? 1 : 0.35} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>

                  {desktop?.rolling && (
                    <div className="lg:col-span-2 xl:col-span-1">
                      <RollingLineCard title="ROLLING 10-GAME STRIKE %" data={desktop.rolling} dataKey="strikePct" colors={colors} domain={[0, 100]} tickFormatter={v => `${v}%`} name="Strike %" />
                    </div>
                  )}

                </div>

                {/* Chart 4 — Strikes Per Game (count distribution) */}
                <ChartCard title="STRIKES PER GAME">
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={strikesData.strikeDist} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                      <XAxis
                        dataKey="label"
                        interval={0}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={30}
                      />
                      <Tooltip content={<CountTooltip />} />
                      <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                        {strikesData.strikeDist.map((entry, i) => (
                          <Cell key={i} fill={colors.accent} fillOpacity={entry.isMax ? 1 : 0.35} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

              </div>
            )
          })()}
        </>
      )}

      {/* ── Spares tab ── */}
      {!isLoading && statsTab === 'spares' && (
        <>
          {!hasGames && <EmptyState oilFilter={oilFilter} opponentName={opponentName} />}
          {hasGames && sparesData && (() => {
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>

                <Ribbon stats={sparesData.ribbon} />

                {/* Chart 1 — Leave Count: Frequency + Conversion combo (+ leave table on desktop) */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
                <div className="min-w-0">
                <ChartCard
                  title="SPARE ATTEMPTS — LEAVE COUNT &amp; CONVERSION RATE"
                  titleRight={
                    <div style={{ display: 'flex', gap: 4 }}>
                      {SPARE_LEAVE_FILTERS.map(({ key, label }) => (
                        <button
                          key={key}
                          onClick={() => setSpareLeaveFilter(key)}
                          style={spareLeaveFilter === key ? {
                            padding: '2px 7px', borderRadius: 6,
                            fontSize: 8, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: '0.05em',
                            background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
                            color: 'var(--accent)',
                            border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
                            cursor: 'pointer',
                          } : {
                            padding: '2px 7px', borderRadius: 6,
                            fontSize: 8, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: '0.05em',
                            color: 'var(--sub)', border: '1px solid var(--border)',
                            background: 'transparent', cursor: 'pointer',
                          }}
                        >
                          {label.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  }
                >
                  <ResponsiveContainer width="100%" height={220}>
                    <ComposedChart data={sparesData.leaveDist} margin={{ left: 8, right: 16, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                      <XAxis
                        dataKey="label"
                        interval={0}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="left"
                        allowDecimals={false}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={30}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        domain={[0, 100]}
                        tickFormatter={v => `${v}%`}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                      />
                      <Tooltip content={<LeaveComboTooltip />} />
                      <Bar yAxisId="left" dataKey="count" fill={colors.accent} fillOpacity={0.45} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                      <Line yAxisId="right" type="natural" dataKey="convRate" stroke={colors.accent} strokeWidth={2} dot={{ r: 3, fill: colors.accent, strokeWidth: 0 }} activeDot={{ r: 4, fill: colors.accent, strokeWidth: 0 }} connectNulls={true} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </ChartCard>
                </div>
                {desktop && (
                  <LeaveTableCard rows={sparesData.leaveRows} filterLabel={LEAVE_TABLE_TITLES[spareLeaveFilter]} />
                )}
                </div>

                {/* Charts 2 + 3 — stacked on mobile, side by side on desktop */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">

                {/* Chart 2 — Rolling Spare Conversion: Overall / Single-Pin / Multi-Pin */}
                <ChartCard
                  title="ROLLING 10-GAME SPARE CONVERSION"
                  titleBelow={
                    <>
                      <LegendDot color={colors.accent} label="OVERALL" />
                      <LegendDot color={colors.sub}   label="SINGLE PIN" />
                      <LegendDot color={colors.third} label="MULTI-PIN" />
                    </>
                  }
                >
                  <ResponsiveContainer width="100%" height={220}>
                    <ComposedChart data={sparesData.rollingConvData} margin={{ left: 0, right: 16, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                      <XAxis
                        dataKey="index"
                        padding={{ left: 12, right: 12 }}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={v => `${v}%`}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                      />
                      <Tooltip content={<RollingConvTooltip />} />
                      <Line type="monotone" dataKey="overall"   stroke={colors.accent} strokeWidth={2.5} dot={false} activeDot={{ r: 4, fill: colors.accent, strokeWidth: 0 }} connectNulls={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="singlePin" stroke={colors.sub}   strokeWidth={1.5} strokeDasharray="5 3" dot={false} connectNulls={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="multiPin"  stroke={colors.third} strokeWidth={1.5} strokeDasharray="2 4" dot={false} connectNulls={false} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </ChartCard>

                {/* Chart 3 — Rolling Split Conversion Rate + window split count */}
                <ChartCard
                  title="ROLLING 10-GAME SPLIT CONVERSION"
                  titleBelow={
                    <>
                      <LegendDot color={colors.accent} label="CONV %" />
                      <LegendDot color={colors.sub}    label="SPLITS IN WINDOW" />
                    </>
                  }
                >
                  <ResponsiveContainer width="100%" height={220}>
                    <ComposedChart data={sparesData.rollingSplitData} margin={{ left: 8, right: 16, top: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                      <XAxis
                        dataKey="index"
                        padding={{ left: 12, right: 12 }}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        yAxisId="left"
                        domain={[0, 100]}
                        tickFormatter={v => `${v}%`}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        allowDecimals={false}
                        tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                        axisLine={false}
                        tickLine={false}
                        width={30}
                      />
                      <Tooltip content={<RollingSplitTooltip />} />
                      <Bar yAxisId="right" dataKey="windowSplits" fill={colors.sub} fillOpacity={0.2} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                      {sparesData.hasSplits
                        ? <Line yAxisId="left" type="monotone" dataKey="splitConvRate" stroke={colors.accent} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: colors.accent, strokeWidth: 0 }} connectNulls={false} isAnimationActive={false} />
                        : null
                      }
                    </ComposedChart>
                  </ResponsiveContainer>
                  {!sparesData.hasSplits && (
                    <div style={{ textAlign: 'center', paddingBottom: 16, fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: 'var(--sub)' }}>No splits recorded</div>
                  )}
                </ChartCard>

                </div>

                {desktop?.opens && (
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
                    <FrameRateCard title="SPARE CONVERSION BY FRAME" data={desktop.perFrame} dataKey="convPct" kind="spare" colors={colors} />
                    <OpensDistCard data={desktop.opens} cleanPct={desktop.cleanPct} colors={colors} />
                    <div className="lg:col-span-2 xl:col-span-1">
                    <OpportunityCostCard
                      avgScore={Math.round(games.reduce((s, g) => s + (g.total_score ?? 0), 0) / games.length)}
                      lostAll={sparesData.opportunity.lostAll}
                      lostNonSplit={sparesData.opportunity.lostNonSplit}
                      hasEstimate={sparesData.opportunity.hasEstimate}
                    />
                    </div>
                  </div>
                )}

              </div>
            )
          })()}
        </>
      )}

      {/* ── Pins tab ── */}
      {!isLoading && statsTab === 'pins' && (
        <>
          {!hasGames && <EmptyState oilFilter={oilFilter} opponentName={opponentName} />}
          {hasGames && pinsData && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4 }}>

              <Ribbon stats={pinsData.ribbon} />

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <ChartCard
                title="FIRST BALL PIN COUNT"
                titleBelow={
                  <>
                    <LegendDot color={colors.accent} label="FIRST BALLS" />
                    <LegendDot color={colors.third}  label="CUMULATIVE % (THIS COUNT OR BETTER)" />
                  </>
                }
              >
                <div style={{ paddingLeft: 12, paddingRight: 12 }}>
                <ResponsiveContainer width="100%" height={200}>
                  <ComposedChart data={pinsData.firstBallDist} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={colors.border} strokeOpacity={0.6} vertical={false} />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      padding={{ left: 16, right: 16 }}
                      tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 9, fill: colors.sub }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      allowDecimals={false}
                      tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      tickFormatter={v => `${v}%`}
                      tick={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, fill: colors.sub }}
                      axisLine={false}
                      tickLine={false}
                      width={40}
                    />
                    <Tooltip content={<FirstBallTooltip />} />
                    <Bar yAxisId="left" dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                      {pinsData.firstBallDist.map((entry, i) => (
                        <Cell key={i} fill={colors.accent} fillOpacity={entry.isMax ? 1 : 0.35} />
                      ))}
                    </Bar>
                    <Line yAxisId="right" type="monotone" dataKey="cumPct" stroke={colors.third} strokeWidth={2} dot={{ r: 3, fill: colors.third, strokeWidth: 0 }} activeDot={{ r: 4, fill: colors.third, strokeWidth: 0 }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
                </div>
              </ChartCard>
              {desktop?.composition && <ScoreCompositionCard composition={desktop.composition} bonusPerStrike={desktop.bonusPerStrike} bonusPerSpare={desktop.bonusPerSpare} colors={colors} />}
              </div>

              {desktop?.pointsPerFrame && (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <PointsPerFrameCard data={desktop.pointsPerFrame} colors={colors} />
                  <RollingLineCard
                    title="ROLLING 10-GAME FIRST-BALL AVERAGE"
                    data={desktop.rolling}
                    dataKey="firstBallAvg"
                    colors={colors}
                    domain={[dataMin => Math.max(0, Math.floor(dataMin - 0.5)), 10]}
                    name="1st ball avg"
                    suffix=""
                  />
                </div>
              )}

            </div>
          )}
        </>
      )}
    </div>
  )
}
