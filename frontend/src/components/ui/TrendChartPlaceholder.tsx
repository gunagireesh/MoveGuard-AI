/**
 * Empty chart frame. It draws axes and gridlines only, never sample data,
 * so nobody mistakes it for a real result. Real series arrive in a later phase.
 */
export default function TrendChartPlaceholder({ message }: { message: string }) {
  const rows = [0, 1, 2, 3, 4]
  return (
    <div className="chart-placeholder">
      <svg viewBox="0 0 400 160" preserveAspectRatio="none" role="img" aria-label="Empty chart: no data yet">
        {rows.map((r) => (
          <line key={r} x1="0" x2="400" y1={20 + r * 30} y2={20 + r * 30} className="chart-placeholder__grid" />
        ))}
        <line x1="0" x2="400" y1="140" y2="140" className="chart-placeholder__axis" />
      </svg>
      <p className="chart-placeholder__message">{message}</p>
    </div>
  )
}
