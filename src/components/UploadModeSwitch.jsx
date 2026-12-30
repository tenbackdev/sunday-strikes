import OilToggle from './OilToggle'

const MODES = [
  { key: 'single', label: 'Single game' },
  { key: 'vs',     label: 'VS match' },
]

// Top of both upload modals: hands off to the other one, so the FAB opens straight
// into an upload instead of asking which kind first.
export default function UploadModeSwitch({ value, onChange, disabled }) {
  return (
    <div className="mb-4">
      <OilToggle value={value} onChange={onChange} options={MODES} ariaLabel="Upload type" disabled={disabled} />
    </div>
  )
}
