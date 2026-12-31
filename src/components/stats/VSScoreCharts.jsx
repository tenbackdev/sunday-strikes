import { useId, useState } from 'react'
import { ChartCard, LegendDot } from '../../lib/chartUtils'
import { AMBER } from '../../lib/chartFormat'

// Three volume-friendly companions to the "My score vs. their score" scatter. Each one
// summarizes the same (my score, their score) pairs, and tapping a slice/square lists every
// game inside it. Slice and square width follow the user's score bucket size (10 or 20).
//
// Hand-drawn SVG rather than Recharts: heatmap squares, clipped range bars and tap-to-select
// columns don't map onto Recharts series. Drawn in a fixed viewBox and scaled to the card width.

const MONO = "'JetBrains Mono', monospace"
const W = 360
const PAD = { l: 38, r: 12, t: 10, b: 30 }
// A slice needs at least this many games for its summary mark (trend point / range bar).
// Smaller slices are still selectable so their games can be listed.
const MIN_SUMMARY_GAMES = 3

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const signed = v => (v > 0 ? `+${v}` : `${v}`)
const resultColor = r => r === 'W' ? 'var(--win)' : r === 'L' ? 'var(--loss)' : 'var(--sub)'
const mean = arr => arr.reduce((s, v) => s + v, 0) / arr.length
const quantile = (sorted, p) => {
  const i = (sorted.length - 1) * p, lo = Math.floor(i)
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo)
}

function record(games) {
  const w = games.filter(g => g.result === 'W').length
  const l = games.filter(g => g.result === 'L').length
  return { w, l, t: games.length - w - l, pct: games.length ? Math.round((w / games.length) * 100) : 0 }
}

// Zoomed lower bound: the 20-pin line at or below the lowest score on either side.
// Score axes still top out at 300.
function scoreFloor(points) {
  if (!points.length) return 100
  return clamp(Math.floor(Math.min(...points.flatMap(p => [p.x, p.y])) / 20) * 20, 0, 200)
}

// Ticks every 40 pins counted down from 300, so 300 is always labelled
function scoreTicks(lo) {
  const t = []
  for (let v = 300; v >= lo; v -= 40) t.push(v)
  return t.reverse()
}

const sliceLabel = (a, size) => `${a}–${a + size >= 300 ? 300 : a + size - 1}`

// Fixed-width slices of my score from `lo` to 300; the last slice also holds 300
function slices(points, lo, size) {
  const out = []
  for (let a = lo; a < 300; a += size) {
    const b = a + size >= 300 ? 300 : a + size - 1
    out.push({ a, games: points.filter(p => p.x >= a && p.x <= b) })
  }
  return out
}

function makeFrame(H, xd, yd) {
  return {
    x: v => PAD.l + ((v - xd[0]) / (xd[1] - xd[0])) * (W - PAD.l - PAD.r),
    y: v => H - PAD.b - ((v - yd[0]) / (yd[1] - yd[0])) * (H - PAD.t - PAD.b),
    top: PAD.t, bot: H - PAD.b, left: PAD.l, right: W - PAD.r,
  }
}

const tickStyle = { fill: 'var(--sub)', fontFamily: MONO, fontSize: 9.5 }
const axisLabelStyle = { fill: 'var(--sub)', fontFamily: MONO, fontSize: 8.5, fontWeight: 700, letterSpacing: '0.06em' }
const gridStyle = { stroke: 'var(--border)', strokeDasharray: '3 3', strokeOpacity: 0.8 }
const tieStyle = { stroke: 'var(--sub)', strokeDasharray: '4 4', strokeOpacity: 0.7, fill: 'none', pointerEvents: 'none' }

function Axes({ f, xTicks, yTicks, xLabel, yLabel, yFormat = v => v }) {
  return (
    <g>
      {xTicks.map(v => (
        <g key={`x${v}`}>
          <line x1={f.x(v)} x2={f.x(v)} y1={f.top} y2={f.bot} style={gridStyle} />
          <text x={f.x(v)} y={f.bot + 13} textAnchor="middle" style={tickStyle}>{v}</text>
        </g>
      ))}
      {yTicks.map(v => (
        <g key={`y${v}`}>
          <line x1={f.left} x2={f.right} y1={f.y(v)} y2={f.y(v)} style={gridStyle} />
          <text x={f.left - 6} y={f.y(v) + 3} textAnchor="end" style={tickStyle}>{yFormat(v)}</text>
        </g>
      ))}
      <text x={f.right} y={f.bot + 26} textAnchor="end" style={axisLabelStyle}>{xLabel}</text>
      <text x={f.left + 4} y={f.top + 9} style={axisLabelStyle}>{yLabel}</text>
    </g>
  )
}

function onActivate(fn) {
  return {
    onClick: fn,
    onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } },
  }
}

// Invisible full-height column that selects one slice of my score
function SliceHit({ f, a, size, active, onSelect }) {
  return (
    <rect
      className={`ss-chart-hit${active ? ' is-on' : ''}`}
      x={f.x(a)} y={f.top} width={f.x(Math.min(a + size, 300)) - f.x(a)} height={f.bot - f.top}
      role="button" tabIndex={0} aria-pressed={active} aria-label={`My score ${sliceLabel(a, size)}`}
      {...onActivate(onSelect)}
    />
  )
}

function Readout({ children }) {
  return (
    <div style={{ margin: '8px 16px 4px', padding: '8px 10px', borderRadius: 8, background: 'color-mix(in srgb, var(--sub) 8%, transparent)', fontFamily: MONO, fontSize: 11, lineHeight: 1.5, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
      {children}
    </div>
  )
}

function RecordText({ games }) {
  const r = record(games)
  return <><span style={{ color: 'var(--win)', fontWeight: 700 }}>{r.w}W</span> <span style={{ color: 'var(--loss)', fontWeight: 700 }}>{r.l}L</span> {r.t}T · {r.pct}% wins</>
}

const LIST_COLS = '20px 30px 30px 36px minmax(0, 1fr) auto'
const right = { textAlign: 'right' }

// Every game in a selection, highest opponent score first (same order as the scatter tooltip)
function GameList({ games }) {
  const rows = [...games].sort((a, b) => b.y - a.y || b.x - a.x)
  return (
    <div style={{ marginTop: 8, maxHeight: 236, overflowY: 'auto', borderTop: '1px solid var(--border)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 8, padding: '4px 2px', position: 'sticky', top: 0, background: 'var(--card)', fontSize: 8.5, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--sub)' }}>
        <span /><span style={right}>YOU</span><span style={right}>THEM</span><span style={right}>±</span><span>OPPONENT</span><span>DATE</span>
      </div>
      {rows.map(g => {
        const c = resultColor(g.result)
        return (
          <div key={g.id} style={{ display: 'grid', gridTemplateColumns: LIST_COLS, gap: 8, alignItems: 'center', padding: '4px 2px', borderBottom: '1px solid color-mix(in srgb, var(--border) 50%, transparent)' }}>
            <span style={{ fontSize: 9, fontWeight: 700, textAlign: 'center', borderRadius: 4, padding: '1px 0', color: c, background: `color-mix(in srgb, ${c} 15%, transparent)` }}>{g.result}</span>
            <span style={{ ...right, fontWeight: 700 }}>{g.x}</span>
            <span style={{ ...right, color: 'var(--sub)' }}>{g.y}</span>
            <span style={{ ...right, color: c }}>{signed(g.x - g.y)}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.oppName}</span>
            <span style={{ color: 'var(--sub)', fontSize: 10 }}>{new Date(g.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' })}</span>
          </div>
        )
      })}
    </div>
  )
}

const dotOpacity = n => clamp(1.6 / Math.sqrt(n / 25), 0.18, 0.9)

// Option A — margin (my score − theirs) against my score, with the average margin per slice
export function MarginByScoreCard({ points, bucketSize, colors }) {
  const [sel, setSel] = useState(null)
  const H = 260
  const lo = scoreFloor(points)
  const M = clamp(Math.ceil(Math.max(0, ...points.map(p => Math.abs(p.x - p.y))) / 40) * 40, 40, 160)
  const f = makeFrame(H, [lo, 300], [-M, M])
  const sl = slices(points, lo, bucketSize)

  const trend = sl.map(s => s.games.length >= MIN_SUMMARY_GAMES
    ? [f.x(Math.min(s.a + bucketSize / 2, 300)), f.y(clamp(mean(s.games.map(g => g.x - g.y)), -M, M))]
    : null)
  let path = '', pen = false
  trend.forEach(p => { if (!p) { pen = false; return } path += `${pen ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; pen = true })

  // Lowest slice from which every summarized slice above it averages a positive margin
  const summarized = sl.filter(s => s.games.length >= MIN_SUMMARY_GAMES)
  const breakEven = summarized.find((s, i) => summarized.slice(i).every(t => mean(t.games.map(g => g.x - g.y)) > 0))
  const selected = sl.find(s => s.a === sel)
  const op = dotOpacity(points.length)

  return (
    <ChartCard
      title="MARGIN BY MY SCORE"
      titleBelow={<>
        <LegendDot color={colors.win} label="WIN" />
        <LegendDot color={colors.loss} label="LOSS" />
        <LegendDot color={AMBER} label="AVG MARGIN" />
      </>}
    >
      <div style={{ paddingLeft: 8, paddingRight: 8 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label="Margin of each match plotted against my score">
          <rect x={f.left} y={f.top} width={f.right - f.left} height={f.y(0) - f.top} style={{ fill: 'var(--win)', fillOpacity: 0.06 }} />
          <rect x={f.left} y={f.y(0)} width={f.right - f.left} height={f.bot - f.y(0)} style={{ fill: 'var(--loss)', fillOpacity: 0.06 }} />
          <Axes f={f} xTicks={scoreTicks(lo)} yTicks={[-M, -M / 2, 0, M / 2, M]} xLabel="MY SCORE →" yLabel="WON BY ↑ / LOST BY ↓" yFormat={signed} />
          <line x1={f.left} x2={f.right} y1={f.y(0)} y2={f.y(0)} style={{ stroke: 'var(--sub)', strokeOpacity: 0.7 }} />
          {points.map(p => (
            <circle key={p.id} cx={f.x(p.x)} cy={f.y(clamp(p.x - p.y, -M, M))} r={2.4} style={{ fill: resultColor(p.result), fillOpacity: op }} />
          ))}
          <path d={path} style={{ stroke: AMBER, strokeWidth: 2.5, fill: 'none', strokeLinejoin: 'round', strokeLinecap: 'round' }} />
          {trend.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={2.5} style={{ fill: AMBER }} />)}
          {sl.map(s => <SliceHit key={s.a} f={f} a={s.a} size={bucketSize} active={s.a === sel} onSelect={() => setSel(s.a === sel ? null : s.a)} />)}
        </svg>
      </div>
      <Readout>
        {selected ? (
          selected.games.length ? <>
            You <b>{sliceLabel(selected.a, bucketSize)}</b> · {selected.games.length} games · <RecordText games={selected.games} /> · avg margin <b>{signed(Math.round(mean(selected.games.map(g => g.x - g.y))))}</b>
            <GameList games={selected.games} />
          </> : <>You {sliceLabel(selected.a, bucketSize)}: no games.</>
        ) : <>
          Average margin <b>{signed(Math.round(mean(points.map(p => p.x - p.y))))}</b> · <RecordText games={points} />.
          {breakEven && <> You stay ahead on average from <b>{breakEven.a}+</b>.</>} Tap a column to list its games.
        </>}
      </Readout>
    </ChartCard>
  )
}

// Option B — my score × their score grouped into squares, colored by win rate
export function ScorePairHeatmapCard({ points, bucketSize }) {
  const [sel, setSel] = useState(null)
  const H = 290
  const lo = scoreFloor(points)
  const f = makeFrame(H, [lo, 300], [lo, 300])
  const n = Math.ceil((300 - lo) / bucketSize)
  const binOf = v => Math.min(Math.floor((v - lo) / bucketSize), n - 1)

  const cells = new Map()
  points.forEach(p => {
    const k = `${binOf(p.x)},${binOf(p.y)}`
    if (!cells.has(k)) cells.set(k, [])
    cells.get(k).push(p)
  })
  const max = Math.max(1, ...[...cells.values()].map(g => g.length))
  const entries = [...cells.entries()].map(([k, games]) => {
    const [i, j] = k.split(',').map(Number)
    return { k, games, a: lo + i * bucketSize, b: lo + j * bucketSize }
  })
  const busiest = entries.reduce((best, e) => (!best || e.games.length > best.games.length ? e : best), null)
  const selected = entries.find(e => e.k === sel)

  return (
    <ChartCard
      title="SCORE MATCHUPS"
      titleBelow={<>
        <LegendDot color="var(--win)" label="MOSTLY WINS" />
        <LegendDot color="var(--sub)" label="EVEN" />
        <LegendDot color="var(--loss)" label="MOSTLY LOSSES" />
      </>}
    >
      <div style={{ paddingLeft: 8, paddingRight: 8 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label="Win rate for each pairing of my score and their score">
          <Axes f={f} xTicks={scoreTicks(lo)} yTicks={scoreTicks(lo)} xLabel="YOU →" yLabel="THEM ↑" />
          {entries.map(e => {
            const r = record(e.games)
            const strength = Math.round(Math.abs(r.pct - 50) * 2)
            const tone = r.pct >= 50 ? 'var(--win)' : 'var(--loss)'
            const x0 = f.x(e.a), x1 = f.x(Math.min(e.a + bucketSize, 300))
            const y0 = f.y(Math.min(e.b + bucketSize, 300)), y1 = f.y(e.b)
            return (
              <g key={e.k}>
                <rect
                  className={`ss-pair-cell${e.k === sel ? ' is-on' : ''}`}
                  x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={3}
                  role="button" tabIndex={0} aria-pressed={e.k === sel}
                  aria-label={`You ${sliceLabel(e.a, bucketSize)}, them ${sliceLabel(e.b, bucketSize)}: ${e.games.length} games`}
                  style={{ fill: `color-mix(in oklab, ${tone} ${strength}%, color-mix(in oklab, var(--sub) 18%, var(--card)))`, fillOpacity: 0.35 + 0.65 * Math.sqrt(e.games.length / max) }}
                  {...onActivate(() => setSel(e.k === sel ? null : e.k))}
                />
                {x1 - x0 >= 13 && (
                  <text x={(x0 + x1) / 2} y={(y0 + y1) / 2} textAnchor="middle" dominantBaseline="central"
                    style={{ fontFamily: MONO, fontSize: bucketSize === 10 ? 7.5 : 9, fontWeight: 700, fill: 'var(--text)', paintOrder: 'stroke', stroke: 'var(--card)', strokeWidth: 2.5, pointerEvents: 'none' }}>
                    {e.games.length}
                  </text>
                )}
              </g>
            )
          })}
          <line x1={f.x(lo)} y1={f.y(lo)} x2={f.x(300)} y2={f.y(300)} style={tieStyle} />
        </svg>
      </div>
      <Readout>
        {selected ? <>
          You <b>{sliceLabel(selected.a, bucketSize)}</b> vs them <b>{sliceLabel(selected.b, bucketSize)}</b> · {selected.games.length} games · <RecordText games={selected.games} />
          <GameList games={selected.games} />
        </> : busiest && <>
          Most common matchup: you <b>{sliceLabel(busiest.a, bucketSize)}</b> vs them <b>{sliceLabel(busiest.b, bucketSize)}</b> ({busiest.games.length} games, {record(busiest.games).pct}% wins). Tap any square to list its games.
        </>}
      </Readout>
    </ChartCard>
  )
}

// Option C — for each slice of my score, the spread of opponent scores (10th–90th whiskers,
// 25th–75th bar, median tick). Green below the tie line, red above it.
export function OpponentRangeCard({ points, bucketSize, colors }) {
  const [sel, setSel] = useState(null)
  const clipId = useId().replace(/:/g, '')
  const H = 260
  const lo = scoreFloor(points)
  const f = makeFrame(H, [lo, 300], [lo, 300])
  const sl = slices(points, lo, bucketSize).map(s => ({ ...s, sorted: s.games.map(g => g.y).sort((a, b) => a - b) }))
  const bars = sl.filter(s => s.games.length >= MIN_SUMMARY_GAMES)
  const selected = sl.find(s => s.a === sel)

  const renderBars = cls => bars.map(s => {
    const cx = f.x(Math.min(s.a + bucketSize / 2, 300)), half = (f.x(s.a + bucketSize) - f.x(s.a)) * 0.3
    const color = cls === 'w' ? 'var(--win)' : 'var(--loss)'
    return (
      <g key={s.a}>
        <line x1={cx} x2={cx} y1={f.y(quantile(s.sorted, 0.9))} y2={f.y(quantile(s.sorted, 0.1))} style={{ stroke: color, strokeWidth: 1.5 }} />
        <rect x={cx - half} width={half * 2} y={f.y(quantile(s.sorted, 0.75))} height={Math.max(1, f.y(quantile(s.sorted, 0.25)) - f.y(quantile(s.sorted, 0.75)))} rx={1.5} style={{ fill: color }} />
      </g>
    )
  })

  return (
    <ChartCard
      title="OPPONENT RANGE BY MY SCORE"
      titleBelow={<>
        <LegendDot color={colors.win} label="BELOW TIE · WIN" />
        <LegendDot color={colors.loss} label="ABOVE TIE · LOSS" />
      </>}
    >
      <div style={{ paddingLeft: 8, paddingRight: 8 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', overflow: 'visible' }} role="img" aria-label="Spread of opponent scores for each range of my score">
          <defs>
            <clipPath id={`${clipId}L`}><polygon points={`${f.x(lo)},${f.y(lo)} ${f.x(300)},${f.top} ${f.left},${f.top}`} /></clipPath>
            <clipPath id={`${clipId}W`}><polygon points={`${f.x(lo)},${f.y(lo)} ${f.x(300)},${f.top} ${f.right},${f.bot} ${f.left},${f.bot}`} /></clipPath>
          </defs>
          <Axes f={f} xTicks={scoreTicks(lo)} yTicks={scoreTicks(lo)} xLabel="MY SCORE →" yLabel="THEIR SCORE ↑" />
          <g clipPath={`url(#${clipId}W)`}>{renderBars('w')}</g>
          <g clipPath={`url(#${clipId}L)`}>{renderBars('l')}</g>
          {bars.map(s => {
            const cx = f.x(Math.min(s.a + bucketSize / 2, 300)), half = (f.x(s.a + bucketSize) - f.x(s.a)) * 0.3
            const my = f.y(quantile(s.sorted, 0.5))
            return <line key={s.a} x1={cx - half - 1} x2={cx + half + 1} y1={my} y2={my} style={{ stroke: 'var(--text)', strokeWidth: 2 }} />
          })}
          <line x1={f.x(lo)} y1={f.y(lo)} x2={f.x(300)} y2={f.y(300)} style={tieStyle} />
          {sl.map(s => <SliceHit key={s.a} f={f} a={s.a} size={bucketSize} active={s.a === sel} onSelect={() => setSel(s.a === sel ? null : s.a)} />)}
        </svg>
      </div>
      <Readout>
        {selected ? (
          !selected.games.length ? <>You {sliceLabel(selected.a, bucketSize)}: no games.</> : <>
            You <b>{sliceLabel(selected.a, bucketSize)}</b> · {selected.games.length} games
            {selected.games.length >= MIN_SUMMARY_GAMES
              ? <> · opponents middle 50% <b>{Math.round(quantile(selected.sorted, 0.25))}–{Math.round(quantile(selected.sorted, 0.75))}</b>, median <b>{Math.round(quantile(selected.sorted, 0.5))}</b></>
              : <>, too few for a bar</>} · <RecordText games={selected.games} />
            <GameList games={selected.games} />
          </>
        ) : <>
          The more of a bar that sits below the dashed tie line, the more often you win at that score. Bars show opponents’ middle 50%, whiskers their 10th–90th percentile. Tap a column to list its games.
        </>}
      </Readout>
    </ChartCard>
  )
}
