export const metricText = (m: { value: number; unit: string }) => `${m.value}${m.unit === 'deg' ? '°' : m.unit === 'spm' || !m.unit ? '' : ` ${m.unit}`}`
