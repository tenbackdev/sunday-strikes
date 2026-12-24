import { useState, useEffect, useRef } from 'react'
import OilToggle from './OilToggle'
import { OIL_FILTERS, oilLabel } from '../lib/oilType'
import { avatarStyle } from '../lib/avatar'
import { opponentName } from '../lib/opponentFilter'

const ACTIVE = {
  background: 'color-mix(in srgb, var(--accent) 15%, transparent)',
  color: 'var(--accent)',
  border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
}
const IDLE = { background: 'var(--elevated)', color: 'var(--sub)', border: '1px solid var(--border)' }

function OppAvatar({ profile, size = 20 }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.48), ...avatarStyle(profile?.avatar_color) }}
    >
      {opponentName(profile).slice(0, 1).toUpperCase()}
    </span>
  )
}

function Chevron({ open }) {
  return (
    <svg
      className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms cubic-bezier(0.32, 0.72, 0, 1)' }}
    >
      <path d="M6 9l6 6 6-6"/>
    </svg>
  )
}

function SectionLabel({ children }) {
  return (
    <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--sub)' }}>
      {children}
    </p>
  )
}

function OptionRow({ active, onClick, leading, label, count }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onClick}
      className="ss-row flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm"
      style={active ? { background: 'color-mix(in srgb, var(--accent) 10%, transparent)', color: 'var(--accent)' } : { color: 'var(--text)' }}
    >
      {leading}
      <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
      {active ? (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6L9 17l-5-5"/>
        </svg>
      ) : count != null && (
        <span className="shrink-0 text-[11px] tabular-nums" style={{ color: 'var(--sub)', fontFamily: "'JetBrains Mono', monospace" }}>{count}</span>
      )}
    </button>
  )
}

function Panel({ showOil, oilFilter, onOilChange, opponents, opponentId, onPick }) {
  return (
    <div
      className="pop-in absolute right-0 top-full z-30 mt-2 w-64 overflow-hidden"
      style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, boxShadow: 'var(--shadow-float)' }}
    >
      {showOil && (
        <div className="px-3 pt-3 pb-1">
          <SectionLabel>Oil</SectionLabel>
          <OilToggle value={oilFilter} onChange={onOilChange} options={OIL_FILTERS} ariaLabel="Filter by oil type" />
        </div>
      )}
      <div className="px-3 pt-3">
        <SectionLabel>Opponent</SectionLabel>
      </div>
      <div role="listbox" aria-label="Filter by VS opponent" className="max-h-[50vh] overflow-y-auto px-1.5 pb-1.5">
        <OptionRow
          active={!opponentId}
          onClick={() => onPick(null)}
          label="Anyone"
          leading={
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--elevated)', color: 'var(--sub)' }}>
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><path d="M16 4.5a3.5 3.5 0 010 7M18 20a6.5 6.5 0 00-2.5-5.1"/>
              </svg>
            </span>
          }
        />
        {opponents.map(o => (
          <OptionRow
            key={o.profile.id}
            active={opponentId === o.profile.id}
            onClick={() => onPick(o.profile.id)}
            label={opponentName(o.profile)}
            leading={<OppAvatar profile={o.profile} size={24} />}
            count={o.count}
          />
        ))}
      </div>
    </div>
  )
}

// Global header filters. Desktop shows the oil toggle and an opponent picker side by side;
// phones fold both into one compact button so the 56px header never grows.
export default function HeaderFilters({ oilFilter, onOilChange, opponents, opponentId, onOpponentChange }) {
  const [open, setOpen] = useState(null) // 'desktop' | 'mobile' | null
  const desktopRef = useRef(null)
  const mobileRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const ref = open === 'desktop' ? desktopRef : mobileRef
    function onPointerDown(e) { if (!ref.current?.contains(e.target)) setOpen(null) }
    function onKeyDown(e) { if (e.key === 'Escape') setOpen(null) }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const active = opponents.find(o => o.profile.id === opponentId)?.profile ?? null
  const hasOpponents = opponents.length > 0
  const showOilText = oilFilter !== 'all' || !active

  function toggle(which) { setOpen(o => o === which ? null : which) }
  function pick(id) { onOpponentChange(id); setOpen(null) }

  const panelProps = { oilFilter, onOilChange, opponents, opponentId, onPick: pick }

  return (
    <>
      {/* Desktop: inline oil toggle + opponent picker */}
      <div className="hidden items-center gap-2 md:flex">
        <OilToggle value={oilFilter} onChange={onOilChange} options={OIL_FILTERS} size="sm" ariaLabel="Filter by oil type" />
        {hasOpponents && (
          <div ref={desktopRef} className="relative flex items-center self-stretch rounded-xl" style={active ? ACTIVE : IDLE}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={open === 'desktop'}
              onClick={() => toggle('desktop')}
              className="ss-chip flex h-full items-center gap-1.5 rounded-xl pl-2 pr-2 text-[11px] font-medium"
            >
              {active ? (
                <>
                  <OppAvatar profile={active} size={18} />
                  <span className="max-w-[96px] truncate">vs {opponentName(active).split(' ')[0]}</span>
                </>
              ) : (
                <span className="pl-0.5">Opponent</span>
              )}
              <Chevron open={open === 'desktop'} />
            </button>
            {active && (
              <button
                type="button"
                onClick={() => onOpponentChange(null)}
                aria-label="Clear opponent filter"
                className="ss-chip mr-1 flex h-6 w-6 items-center justify-center rounded-lg"
              >
                <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              </button>
            )}
            {open === 'desktop' && <Panel {...panelProps} showOil={false} />}
          </div>
        )}
      </div>

      {/* Mobile: one button that summarizes both filters */}
      <div className="md:hidden">
        {hasOpponents ? (
          <div ref={mobileRef} className="relative">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open === 'mobile'}
              aria-label={`Filters: ${oilLabel(oilFilter)} oil${active ? `, vs ${opponentName(active)}` : ''}`}
              onClick={() => toggle('mobile')}
              className="ss-chip flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-medium"
              style={oilFilter !== 'all' || active ? ACTIVE : IDLE}
            >
              <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>
              </svg>
              {showOilText && <span>{oilLabel(oilFilter)}</span>}
              {active && <OppAvatar profile={active} size={18} />}
              <Chevron open={open === 'mobile'} />
            </button>
            {open === 'mobile' && <Panel {...panelProps} showOil />}
          </div>
        ) : (
          <OilToggle value={oilFilter} onChange={onOilChange} options={OIL_FILTERS} size="sm" ariaLabel="Filter by oil type" />
        )}
      </div>
    </>
  )
}
