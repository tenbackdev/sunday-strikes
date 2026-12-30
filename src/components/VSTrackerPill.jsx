import { useState, useEffect, useRef } from 'react'
import { opponentName } from '../lib/opponentFilter'
import {
  sessionStandings, sessionTotals, sessionLabel, recordText, margin, isLive, canContinue,
} from '../lib/vsSession'

const firstName = profile => opponentName(profile).split(/[\s@]/)[0]
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n)
const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : 'even'
const RESULT_WORD = { W: 'Won', L: 'Lost', T: 'Tied' }

function PillStat({ label, mine, theirs, className }) {
  return (
    <span className={className}><span className="lab">{label}</span><b>{mine}</b>·{theirs}</span>
  )
}

function Pill({ standings, live, flashMatch, hasUnseen, userId, onOpen, buttonRef }) {
  const s = standings[0]
  const mine = sessionTotals(s.games.map(m => m.myGame))
  const theirs = sessionTotals(s.games.map(m => m.theirGame))
  const flashFor = flashMatch && standings.find(x => x.id === flashMatch.opponentProfile.id)
  const gameNo = flashFor ? flashFor.games.indexOf(flashMatch) + 1 : 0

  return (
    <button ref={buttonRef} type="button" className="vs-pill" onClick={onOpen}
      aria-label={`VS ${firstName(s.profile)}: ${recordText(s)}, ${signed(s.diff)} pins. Open tracker`}>
      <span className="vs-pill-inner">
        <span className={`vs-pill-face ${flashFor ? 'off' : ''}`}>
          <span className="vs-pill-top">
            {live && <span className="vs-live-dot" />}
            <span className="vs-pill-opp">vs {firstName(s.profile)}</span>
            <span className="vs-num">{recordText(s)}</span>
            <span className="vs-pill-sep" />
            <span className={`vs-num ${tone(s.diff)}`}>{s.diff > 0 ? '▲' : s.diff < 0 ? '▼' : '='} {Math.abs(s.diff)}</span>
            {standings.length > 1 && <span className="vs-pill-more">+{standings.length - 1}</span>}
          </span>
          <span className="vs-pill-stats">
            <PillStat label="AVG" mine={mine.avg} theirs={theirs.avg} />
            <PillStat label="X" mine={mine.strikes} theirs={theirs.strikes} />
            <PillStat label="OPEN" mine={mine.opens} theirs={theirs.opens} />
            <PillStat label="1ST" mine={mine.firstBall.toFixed(1)} theirs={theirs.firstBall.toFixed(1)} className="vs-pill-wide" />
          </span>
        </span>
        <span className={`vs-pill-face ${flashFor ? '' : 'off'}`} aria-live="polite">
          {flashFor && (
            <>
              <span className="vs-flash-kicker">
                {flashMatch.submitter_id === userId ? `Game ${gameNo} saved` : `${firstName(flashFor.profile)} posted game ${gameNo}`}
              </span>
              <span className="vs-flash-main">
                <span className={tone(margin(flashMatch))}>{RESULT_WORD[flashMatch.result]}</span>
                {` ${flashMatch.myGame.total_score}–${flashMatch.theirGame.total_score} · now ${recordText(flashFor)}`}
              </span>
            </>
          )}
        </span>
      </span>
      {hasUnseen && <span className="vs-pill-badge" />}
    </button>
  )
}

// Cumulative pin differential, with each game's own margin as a bar behind it.
function LeadChart({ games }) {
  const W = 520, H = 190, padL = 52, padR = 58, padT = 16, padB = 28
  const points = games.reduce((pts, m, i) => {
    const d = margin(m)
    return [...pts, { x: i + 1, d, v: pts[i].v + d }]
  }, [{ x: 0, d: 0, v: 0 }])
  const played = points.slice(1)
  const last = points.at(-1)
  const max = Math.ceil(Math.max(40, ...points.flatMap(p => [Math.abs(p.v), Math.abs(p.d)])) / 20) * 20
  const n = Math.max(games.length, 3)
  const X = i => padL + (i / n) * (W - padL - padR)
  const Y = v => padT + (1 - (v + max) / (2 * max)) * (H - padT - padB)
  const barW = Math.min(30, (W - padL - padR) / n * 0.6)
  const step = n > 12 ? 3 : n > 8 ? 2 : 1
  // First and last always get a label; skip a stepped one that would run into the last
  const showLabel = x => x === 1 || x === last.x || (x % step === 0 && last.x - x >= step)

  return (
    <svg className="vs-lead-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Running pin difference by game, now ${signed(last.v)}`}>
      <line className="zero" x1={padL} x2={W - padR} y1={Y(0)} y2={Y(0)} />
      {[max, 0, -max].map(v => (
        <text key={v} x={padL - 6} y={Y(v) + 4} textAnchor="end">{v === 0 ? 0 : signed(v)}</text>
      ))}
      {played.map(p => (
        <rect key={p.x} className={p.d >= 0 ? 'bar-up' : 'bar-down'} x={X(p.x) - barW / 2} y={Math.min(Y(0), Y(p.d))}
          width={barW} height={Math.max(1, Math.abs(Y(p.d) - Y(0)))} rx="3" />
      ))}
      <path className="line" d={points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x)},${Y(p.v)}`).join(' ')} />
      {played.map(p => <circle key={p.x} className="dot" cx={X(p.x)} cy={Y(p.v)} r={n > 12 ? 3 : 4} />)}
      <text className="lbl" x={X(last.x) + 8} y={Y(last.v) + 6}>{signed(last.v)}</text>
      {played.filter(p => showLabel(p.x)).map(p => (
        <text key={p.x} x={X(p.x)} y={H - 6} textAnchor="middle">G{p.x}</text>
      ))}
    </svg>
  )
}

function LeadTab({ standing, userId, showCallout }) {
  const { games, diff, profile } = standing
  const opp = firstName(profile)
  const compact = games.length > 8
  return (
    <>
      <LeadChart games={games} />
      <div className="vs-legend">
        <span><i className="won" />Won game by</span>
        <span><i className="lost" />Lost game by</span>
        <span><i className="run" />Running diff</span>
      </div>
      <div className={`vs-games ${compact ? 'compact' : ''}`}>
        {games.map((m, i) => (
          <div key={m.id} className="vs-game-row">
            <span className="vs-mono">G{i + 1}</span>
            {!compact && <span className={`vs-pip ${tone(margin(m))}`}>{m.result}</span>}
            <span>
              <span className="vs-num">{m.myGame.total_score}<span className="dash">–</span>{m.theirGame.total_score}</span>
              {!compact && <span className="by"> · posted by {m.submitter_id === userId ? 'you' : opp}</span>}
            </span>
            <span className={`vs-num ${tone(margin(m))}`}>{signed(margin(m))}</span>
          </div>
        ))}
      </div>
      {showCallout && (
        <div className="vs-callout">
          {diff === 0 ? 'Next game decides the pin lead.' : (
            <>{diff > 0 ? `${opp} needs` : 'You need'} to win the next game by <b>{Math.abs(diff) + 1}+</b> to take the pin lead.</>
          )}
        </div>
      )}
    </>
  )
}

function ScoreChips({ scores }) {
  const hi = Math.max(...scores), lo = Math.min(...scores)
  return (
    <div className="vs-chips">
      {scores.map((s, i) => <span key={i} className={hi === lo ? '' : s === hi ? 'hi' : s === lo ? 'lo' : ''}>{s}</span>)}
    </div>
  )
}

function StatsTab({ standing }) {
  const me = sessionTotals(standing.games.map(m => m.myGame))
  const them = sessionTotals(standing.games.map(m => m.theirGame))
  const opp = firstName(standing.profile)
  // key drives the comparison; better: 1 = higher wins, -1 = lower wins, 0 = not compared
  const rows = [
    { label: 'Session average', key: 'avg', better: 1 },
    { label: 'Total pinfall', key: 'total', better: 1 },
    { label: 'Games', key: 'games', better: 0 },
    { label: 'Highest score', key: 'high', better: 1 },
    { label: 'Lowest score', key: 'low', better: 1 },
    { label: 'First ball avg', key: 'firstBall', better: 1, format: t => t.firstBall.toFixed(1) },
    { label: 'Strikes', key: 'strikes', better: 1, perGame: true },
    { label: 'Spares', key: 'spares', better: 1, perGame: true },
    { label: 'Open frames', key: 'opens', better: -1, perGame: true },
    { label: 'Splits', key: 'splits', better: -1 },
    { label: 'Splits converted', key: 'conv', better: 1, format: t => `${t.conv}/${t.splits}` },
    { label: 'Gutters', key: 'gutters', better: -1 },
  ]
  const cell = (row, own, other) => (
    <td>
      <span className={`val ${(own[row.key] - other[row.key]) * row.better > 0 ? 'best' : ''}`}>
        {row.format ? row.format(own) : own[row.key]}
      </span>
      {row.perGame && <span className="pg">{(own[row.key] / own.games).toFixed(1)} / game</span>}
    </td>
  )
  return (
    <>
      <table className="vs-stat-table">
        <thead><tr><th /><th className="vs-mono">You</th><th className="vs-mono">{opp}</th></tr></thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.key}><td>{row.label}</td>{cell(row, me, them)}{cell(row, them, me)}</tr>
          ))}
        </tbody>
      </table>
      <div className="vs-mono" style={{ margin: '14px 0 6px' }}>This session&apos;s games</div>
      <div className="vs-who">You</div>
      <ScoreChips scores={me.scores} />
      <div className="vs-who">{opponentName(standing.profile)}</div>
      <ScoreChips scores={them.scores} />
      <p className="vs-foot">The dot marks the better number in each row. Stats count only this session&apos;s games against {opp}.</p>
    </>
  )
}

function TrackerSheet({ session, standings, now, userId, onClose }) {
  const [opponentId, setOpponentId] = useState(standings[0].id)
  const [tab, setTab] = useState('lead')
  const closeRef = useRef(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const s = standings.find(x => x.id === opponentId) ?? standings[0]
  const opp = firstName(s.profile)
  const headline = s.diff > 0 ? `You're up ${s.diff} pins` : s.diff < 0 ? `${opp} is up ${-s.diff} pins` : 'Dead even on pins'
  const record = s.w > s.l ? `You lead ${recordText(s)}`
    : s.w < s.l ? `${opp} leads ${recordText({ ...s, w: s.l, l: s.w })}`
    : `Tied ${recordText(s)}`
  const total = side => s.games.reduce((t, m) => t + m[side].total_score, 0)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center modal-overlay"
      style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-label="VS tracker" className="vs-sheet modal-enter">
        <div className="vs-sheet-head">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {isLive(s.games, now) && <span className="vs-live-dot" />}
                <span className="vs-mono">{sessionLabel(session, now)} · vs {opponentName(s.profile)}</span>
              </div>
              <h2 className={`vs-headline ${tone(s.diff)}`}>{headline}</h2>
              <div className="vs-sub">{record} in games · {total('myGame')} – {total('theirGame')} total</div>
            </div>
            <button ref={closeRef} type="button" className="vs-close" onClick={onClose} aria-label="Close">✕</button>
          </div>
          {standings.length > 1 && (
            <div className="vs-opp-tabs">
              {standings.map(x => (
                <button key={x.id} type="button" aria-pressed={x.id === s.id} onClick={() => setOpponentId(x.id)}>
                  {firstName(x.profile)} {recordText(x)}
                </button>
              ))}
            </div>
          )}
          <div className="vs-view-tabs">
            <button type="button" aria-pressed={tab === 'lead'} onClick={() => setTab('lead')}>Lead</button>
            <button type="button" aria-pressed={tab === 'stats'} onClick={() => setTab('stats')}>Session stats</button>
          </div>
        </div>
        <div className="vs-sheet-body">
          {tab === 'lead'
            ? <LeadTab standing={s} userId={userId} showCallout={canContinue(s.games, now)} />
            : <StatsTab standing={s} />}
        </div>
      </section>
    </div>
  )
}

// Floating VS standings on every page while there's a VS game in the last 24 hours.
// Deliberately ignores the header's oil/opponent filters: it always shows the live session.
// vsSession is useVsSession's result, owned by Layout so the upload button can read it too.
export default function VSTrackerPill({ userId, vsSession }) {
  const { session, now, flashId, hasUnseen, markSeen } = vsSession
  const [open, setOpen] = useState(false)
  const pillRef = useRef(null)
  const closeRef = useRef(null)

  // Stable handler so the sheet's focus effect runs only when it opens
  useEffect(() => {
    closeRef.current = () => { markSeen(); setOpen(false); pillRef.current?.focus() }
  }, [markSeen])
  const [handleClose] = useState(() => () => closeRef.current?.())

  if (session.length === 0) return null
  const standings = sessionStandings(session)

  return (
    <>
      <Pill
        buttonRef={pillRef}
        standings={standings}
        live={isLive(session, now)}
        flashMatch={session.find(m => m.id === flashId)}
        hasUnseen={hasUnseen && !open}
        userId={userId}
        onOpen={() => { markSeen(); setOpen(true) }}
      />
      {open && <TrackerSheet session={session} standings={standings} now={now} userId={userId} onClose={handleClose} />}
    </>
  )
}
