/** A row of large buttons where one (or several) can be chosen. */
export default function Choice<V extends string>({ label, options, value, onChange, big }: { label: string; options: { value: V; label: string }[]; value: V | null | V[]; onChange: (v: V) => void; big?: boolean }) {
  const on = (v: V) => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={on(o.value)} className={`choice__btn ${big ? 'choice__btn--big' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
