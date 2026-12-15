import { useState } from 'react'
import { useT } from '../../i18n'

/** Small SVG charts. Bars show totals per period, the line shows one value per workout. Both have a table view. */
export interface Point { label: string; full: string; value: number }

const W = 640
const H = 200
const PAD = { l: 36, r: 8, t: 12, b: 28 }

function niceMax(v: number) {
  if (v <= 4) return 4
  const p = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 4, 5, 10].map((m) => m * p).find((m) => m >= v)!
}

export function Chart({ kind, points, title, unit = '', max }: { kind: 'bars' | 'line'; points: Point[]; title: string; unit?: string; max?: number }) {
  const t = useT()
  const [at, setAt] = useState<number | null>(null)
  const top = max ?? niceMax(Math.max(0, ...points.map((p) => p.value)))
  const step = (W - PAD.l - PAD.r) / Math.max(1, points.length)
  const x = (i: number) => PAD.l + step * (i + 0.5)
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / top)
  const bw = Math.min(24, step * 0.6)
  const bar = (i: number, v: number) => {
    const h = y(0) - y(v)
    const r = Math.min(4, h)
    const l = x(i) - bw / 2
    return `M${l} ${y(0)}V${y(v) + r}q0 ${-r} ${r} ${-r}H${l + bw - r}q${r} 0 ${r} ${r}V${y(0)}Z`
  }
  const every = Math.ceil(points.length / 8)
  const hot = at === null ? null : points[at]
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <div className="chart__plot" onPointerLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${points.map((p) => `${p.full}: ${p.value}${unit}`).join('. ')}`}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(top * f)} y2={y(top * f)} className="chart__grid" />
              <text x={PAD.l - 6} y={y(top * f) + 4} textAnchor="end">{top * f}</text>
            </g>
          ))}
          {kind === 'bars' && points.map((p, i) => p.value > 0 && <path key={p.full} d={bar(i, p.value)} className={`chart__bar ${at === i ? 'is-hot' : ''}`} />)}
          {kind === 'line' && (
            <>
              {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={y(0)} className="chart__cross" />}
              <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} className="chart__line" />
              {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={at === i ? 6 : 4.5} className="chart__dot" />)}
            </>
          )}
          {points.map((p, i) => (i % every === 0 || i === points.length - 1) && <text key={p.full + i} x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text>)}
          {points.map((_, i) => <rect key={i} x={PAD.l + step * i} y={0} width={step} height={H} fill="transparent" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} />)}
        </svg>
        {hot && at !== null && (
          <div className="chart__tip" style={{ left: `${(x(at) / W) * 100}%`, top: `${(y(hot.value) / H) * 100}%` }}>
            <strong>{hot.value}{unit}</strong> {hot.full}
          </div>
        )}
      </div>
      <details className="fold fold--plain">
        <summary>{t('p.table')}</summary>
        <div className="table-wrap">
          <table className="table"><tbody>{points.map((p, i) => <tr key={i}><th scope="row">{p.full}</th><td>{p.value}{unit}</td></tr>)}</tbody></table>
        </div>
      </details>
    </figure>
  )
}
