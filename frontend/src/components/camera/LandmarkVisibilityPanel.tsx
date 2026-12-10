import { JOINT_GROUPS, LANDMARK_NAMES, VISIBILITY_THRESHOLD } from '../../features/pose/landmarks'

function Bar({ value, label }: { value: number | null; label: string }) {
  const pct = value === null ? 0 : Math.round(value * 100)
  const good = value !== null && value >= VISIBILITY_THRESHOLD
  return (
    <div className="vis-bar" title={`${label}: ${value === null ? 'n/a' : pct + '%'}`}>
      <div className="vis-bar__track">
        <div className={`vis-bar__fill ${good ? 'is-good' : ''}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="vis-bar__value">{value === null ? '—' : `${pct}%`}</span>
    </div>
  )
}

/** Shows MediaPipe's own per-landmark visibility score (its confidence that the point is in view and not hidden). */
export default function LandmarkVisibilityPanel({ visibility }: { visibility: number[] | null }) {
  const visibleCount = visibility ? visibility.filter((v) => v >= VISIBILITY_THRESHOLD).length : 0

  return (
    <div className="vis-panel">
      <p className="vis-panel__summary">
        <strong>{visibility ? visibleCount : '—'}</strong> of 33 landmarks visible
        <span className="vis-panel__note"> (score ≥ {Math.round(VISIBILITY_THRESHOLD * 100)}%)</span>
      </p>

      <div className="vis-table" role="table" aria-label="Landmark visibility by body part">
        <div className="vis-table__row vis-table__row--head" role="row">
          <span role="columnheader">Body part</span>
          <span role="columnheader">Left</span>
          <span role="columnheader">Right</span>
        </div>
        {JOINT_GROUPS.map((g) => (
          <div className="vis-table__row" role="row" key={g.label}>
            <span role="cell" className="vis-table__label">
              {g.label}
            </span>
            <span role="cell">
              <Bar value={visibility ? visibility[g.left] : null} label={`${g.label} ${g.right === undefined ? '' : 'left'}`} />
            </span>
            <span role="cell">{g.right !== undefined && <Bar value={visibility ? visibility[g.right] : null} label={`${g.label} right`} />}</span>
          </div>
        ))}
      </div>

      <details className="vis-details">
        <summary>All 33 landmarks</summary>
        <ol className="vis-all">
          {LANDMARK_NAMES.map((name, i) => (
            <li key={name}>
              <span className="vis-all__name">
                {i}. {name}
              </span>
              <Bar value={visibility ? visibility[i] : null} label={name} />
            </li>
          ))}
        </ol>
      </details>
    </div>
  )
}
