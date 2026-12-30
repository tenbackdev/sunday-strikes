import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import OilToggle from './OilToggle'
import { OIL_FILTERS } from '../lib/oilType'
import { TIME_FILTERS } from '../lib/timeFilter'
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
    <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--sub)' }}>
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

function OpponentList({ opponents, opponentId, onPick, className }) {
  return (
    <div role="listbox" aria-label="Filter by VS opponent" className={className}>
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
  )
}

// Desktop opponent dropdown
function Panel({ opponents, opponentId, onPick }) {
  return (
    <div
      className="pop-in absolute right-0 top-full z-30 mt-2 w-64 overflow-hidden"
      style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, boxShadow: 'var(--shadow-float)' }}
    >
      <div className="px-3 pt-3">
        <SectionLabel>Opponent</SectionLabel>
      </div>
      <OpponentList opponents={opponents} opponentId={opponentId} onPick={onPick} className="max-h-[50vh] overflow-y-auto px-1.5 pb-1.5" />
    </div>
  )
}

// Phone bottom sheet with every filter the page uses. Portaled to <body> because the
// header's backdrop-filter would otherwise trap position: fixed inside the 56px bar.
function FiltersSheet({ timeFilter, onTimeChange, oilFilter, onOilChange, opponents, opponentId, onOpponentChange, activeCount, onClearAll, onClose }) {
  useEffect(() => {
    function onKeyDown(e) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end md:hidden">
      <div className="absolute inset-0 modal-overlay" style={{ background: 'rgba(0,0,0,0.5)' }} onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        className="sheet-up relative flex max-h-[85vh] w-full flex-col"
        style={{ background: 'var(--card)', borderRadius: '20px 20px 0 0', boxShadow: 'var(--shadow-float)' }}
      >
        <div className="mx-auto mt-2 h-1 w-9 rounded-full" style={{ background: 'var(--border)' }} />
        <div className="flex items-center justify-between px-4 pt-2">
          <h3 className="text-[17px] font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif", letterSpacing: '-0.01em', color: 'var(--text)' }}>Filters</h3>
          <button type="button" onClick={onClose} aria-label="Close filters" className="ss-chip flex h-8 w-8 items-center justify-center rounded-lg" style={{ color: 'var(--sub)' }}>
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-4 pb-4 pt-3">
          {timeFilter != null && (
            <div>
              <SectionLabel>Time</SectionLabel>
              <OilToggle value={timeFilter} onChange={onTimeChange} options={TIME_FILTERS} ariaLabel="Time range" />
            </div>
          )}
          <div>
            <SectionLabel>Oil</SectionLabel>
            <OilToggle value={oilFilter} onChange={onOilChange} options={OIL_FILTERS} ariaLabel="Filter by oil type" />
          </div>
          {opponents.length > 0 && (
            <div>
              <SectionLabel>Opponent</SectionLabel>
              <OpponentList opponents={opponents} opponentId={opponentId} onPick={onOpponentChange} className="-mx-2" />
            </div>
          )}
        </div>
        <div className="flex gap-2 px-4 pb-6 pt-3" style={{ borderTop: '1px solid var(--line)' }}>
          <button
            type="button"
            onClick={onClearAll}
            disabled={!activeCount}
            className="ss-chip h-10 rounded-lg px-4 text-sm font-semibold disabled:opacity-40"
            style={{ color: 'var(--sub)' }}
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 flex-1 rounded-lg text-sm font-semibold transition-transform active:scale-[0.98]"
            style={{ background: 'var(--accent)', color: 'var(--acc-text)' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// Global header filters. Desktop shows the controls inline; phones get one icon button
// with a count badge that opens a sheet, and Layout lists what's set under the page title.
// timeFilter is null on pages that keep their own time range.
export default function HeaderFilters({
  timeFilter = null, onTimeChange,
  oilFilter, onOilChange,
  opponents, opponentId, onOpponentChange,
  sheetOpen, onSheetOpenChange,
}) {
  const [open, setOpen] = useState(false)
  const desktopRef = useRef(null)

  useEffect(() => {
    if (!open) return
    function onPointerDown(e) { if (!desktopRef.current?.contains(e.target)) setOpen(false) }
    function onKeyDown(e) { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const active = opponents.find(o => o.profile.id === opponentId)?.profile ?? null
  const hasOpponents = opponents.length > 0
  const activeCount = (timeFilter != null && timeFilter !== 'all') + (oilFilter !== 'all') + !!active

  function pick(id) { onOpponentChange(id); setOpen(false) }
  function clearAll() {
    if (timeFilter != null) onTimeChange('all')
    onOilChange('all')
    onOpponentChange(null)
  }

  return (
    <>
      {/* Desktop: inline time (My Games only), oil toggle, opponent picker */}
      <div className="hidden items-center gap-2 md:flex">
        {timeFilter != null && (
          <OilToggle value={timeFilter} onChange={onTimeChange} options={TIME_FILTERS} size="sm" ariaLabel="Time range" />
        )}
        <OilToggle value={oilFilter} onChange={onOilChange} options={OIL_FILTERS} size="sm" ariaLabel="Filter by oil type" />
        {hasOpponents && (
          <div ref={desktopRef} className="relative flex items-center self-stretch rounded-xl" style={active ? ACTIVE : IDLE}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={open}
              onClick={() => setOpen(o => !o)}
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
              <Chevron open={open} />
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
            {open && <Panel opponents={opponents} opponentId={opponentId} onPick={pick} />}
          </div>
        )}
      </div>

      {/* Mobile: one icon button with a count of what's set */}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        aria-label={activeCount ? `Filters, ${activeCount} set` : 'Filters'}
        onClick={() => onSheetOpenChange(true)}
        className="ss-chip relative flex h-8 w-9 items-center justify-center rounded-xl md:hidden"
        style={activeCount ? ACTIVE : IDLE}
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>
        </svg>
        {activeCount > 0 && (
          <span
            className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold"
            style={{ background: 'var(--accent)', color: 'var(--acc-text)', boxShadow: '0 0 0 2px var(--card)' }}
          >
            {activeCount}
          </span>
        )}
      </button>
      {sheetOpen && (
        <FiltersSheet
          timeFilter={timeFilter}
          onTimeChange={onTimeChange}
          oilFilter={oilFilter}
          onOilChange={onOilChange}
          opponents={opponents}
          opponentId={opponentId}
          onOpponentChange={onOpponentChange}
          activeCount={activeCount}
          onClearAll={clearAll}
          onClose={() => onSheetOpenChange(false)}
        />
      )}
    </>
  )
}
