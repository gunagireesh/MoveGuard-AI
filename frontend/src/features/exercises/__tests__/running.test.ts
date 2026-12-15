import { describe, expect, it } from 'vitest'
import { RunningModule } from '../running'
import { figure, run, type Half } from './figure'

const runner = (t: number, spm: number, lean = 5) => {
  const phase = (t / 60000) * spm * Math.PI
  const leg = (dir: number): Half => {
    const lift = Math.max(0, Math.sin(phase) * dir) * 70
    return { shoulder: [600 + lean * 3.5, 200], hip: [600, 400], knee: [620 + lift / 2, 520 - lift / 2], ankle: [600 - lift / 2, 640 - lift] }
  }
  return figure(leg(1), leg(-1))
}

describe('running', () => {
  it('measures cadence when tracking is steady', () => {
    const a = new RunningModule('side')
    run(a, 20000, (t) => runner(t, 160))
    expect(a.cadence()).toBeGreaterThanOrEqual(155)
    expect(a.cadence()).toBeLessThanOrEqual(165)
    expect(a.finish().metrics[0].code).toBe('cadence')
  })
  it('shows no cadence with a slow camera, poor tracking, few steps or standing still', () => {
    const slow = new RunningModule('side')
    run(slow, 30000, (t) => runner(t, 160), 120)
    expect(slow.cadence()).toBeNull()
    const lost = new RunningModule('side')
    run(lost, 20000, (t) => (t % 2000 < 900 ? undefined : runner(t, 160)))
    expect(lost.cadence()).toBeNull()
    const short = new RunningModule('side')
    run(short, 3000, (t) => runner(t, 160))
    expect(short.cadence()).toBeNull()
    const still = new RunningModule('side')
    run(still, 20000, () => runner(0, 160))
    expect(still.finish().metrics).toEqual([])
    expect(still.snapshot(20000).phase).toBe('waiting')
  })
  it('notices a strong forward lean in side view only', () => {
    const a = new RunningModule('side')
    run(a, 10000, (t) => runner(t, 160, 25))
    expect(a.finish().observations.map((o) => o.code)).toEqual(['run_lean'])
    const b = new RunningModule('front')
    run(b, 10000, (t) => runner(t, 160, 25))
    expect(b.finish().observations).toEqual([])
  })
  it('never reports distance or pace', () => {
    const a = new RunningModule('side')
    run(a, 20000, (t) => runner(t, 160))
    expect(JSON.stringify(a.finish())).not.toMatch(/distance|pace/)
  })
})
