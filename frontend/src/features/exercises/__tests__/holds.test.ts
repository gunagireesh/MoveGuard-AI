import { describe, expect, it } from 'vitest'
import { plankModule, yogaModule } from '../holds'
import { figure, go, hingeFigure, plankFigure, run, sideFigure, type Half, type P } from './figure'

describe('plank', () => {
  it('times the hold while the body is straight', () => {
    const a = plankModule()
    run(a, 12000, () => sideFigure(plankFigure(175)))
    const r = a.finish(12000)
    expect(r.holdMs).toBeGreaterThan(11000)
    expect(r.holdMs).toBeLessThanOrEqual(12000)
    expect(r.observations).toEqual([])
  })
  it('tells sagging from lifted hips', () => {
    for (const [sag, code] of [[40, 'body_sag'], [-40, 'hips_high']] as const) {
      const a = plankModule()
      run(a, 5000, () => sideFigure(plankFigure(175, sag)))
      expect(a.snapshot(5000).cues).toEqual([code])
      expect(a.finish(5000).observations[0].code).toBe(code)
    }
  })
  it('adds no time while standing, lying flat or not visible', () => {
    const flat: Half = { ...plankFigure(175), shoulder: [800, 590], elbow: [840, 600], wrist: [880, 600], hip: [590, 592], knee: [450, 592] }
    for (const f of [() => sideFigure(hingeFigure(0, 0)), () => sideFigure(flat), () => undefined]) {
      const a = plankModule()
      run(a, 4000, f)
      expect(a.finish(4000).holdMs).toBe(0)
    }
  })
  it('does not add the missing time after a gap', () => {
    const a = plankModule()
    run(a, 3000, () => sideFigure(plankFigure(175)))
    run(a, 3000, () => sideFigure(plankFigure(175)), undefined, 60000)
    expect(a.finish(63000).holdMs).toBeLessThan(6000)
  })
  it('notices an unsteady hold', () => {
    const a = plankModule()
    run(a, 8000, (t) => sideFigure(plankFigure(175, 28 * Math.sin(t / 250))))
    expect(a.finish(8000).observations.map((o) => o.code)).toContain('plank_sway')
  })
})

/** One half of a person facing the camera. The person's left is image-right (dir 1). */
const half = (dir: 1 | -1, ankle: P, knee: P, o: { lean?: number; arms?: 'out' | 'low' } = {}): Half => {
  const sh = go([640, 350], o.lean ?? 0, 200)
  const shoulder: P = [sh[0] + dir * 70, sh[1]]
  const wrist: P = o.arms === 'out' ? [shoulder[0] + dir * 180, shoulder[1]] : o.arms === 'low' ? [shoulder[0] + dir * 140, shoulder[1] + 100] : [shoulder[0] + dir * 20, shoulder[1] + 190]
  return { hip: [640 + dir * 40, 350], shoulder, elbow: [(shoulder[0] + wrist[0]) / 2, (shoulder[1] + wrist[1]) / 2], wrist, knee, ankle }
}

describe('yoga', () => {
  const hold = (pose: Parameters<typeof yogaModule>[0], f: ReturnType<typeof figure>) => {
    const a = yogaModule(pose)
    run(a, 6000, () => f)
    const r = a.finish(6000)
    return { ms: r.holdMs ?? 0, codes: r.observations.map((o) => o.code), metrics: r.metrics.map((m) => m.code) }
  }
  const stand = (lean = 0) => figure(half(1, [690, 650], [685, 500], { lean }), half(-1, [590, 650], [595, 500], { lean }))

  it('mountain: holds, and notices a lean', () => {
    expect(hold('mountain', stand()).ms).toBeGreaterThan(4500)
    expect(hold('mountain', stand()).codes).toEqual([])
    expect(hold('mountain', stand(10)).codes).toContain('stand_tall')
  })
  it('tree: needs a lifted foot, and warns about a foot on the knee', () => {
    const tree = (ankleY: number) => hold('tree', figure(half(1, [690, 650], [685, 500]), half(-1, [650, ankleY], [520, 470])))
    expect(tree(560).ms).toBeGreaterThan(4500)
    expect(tree(560).metrics).toContain('hold_left')
    expect(tree(560).codes).toEqual([])
    expect(tree(505).codes).toContain('foot_off_knee')
    expect(hold('tree', stand()).ms).toBe(0)
  })
  it('warrior 2: checks the front knee and the arms', () => {
    const good = hold('warrior2', figure(half(1, [860, 600], [850, 380], { arms: 'out' }), half(-1, [380, 600], [490, 475], { arms: 'out' })))
    expect(good.ms).toBeGreaterThan(4500)
    expect(good.codes).toEqual([])
    const off = hold('warrior2', figure(half(1, [860, 600], [800, 440], { arms: 'low' }), half(-1, [380, 600], [490, 475], { arms: 'low' })))
    expect(off.codes).toContain('arms_level')
    expect(off.codes).toContain('bend_front_knee')
  })
  it('chair and downward dog, side view', () => {
    const chair = hingeFigure(25, 85)
    chair.elbow = [chair.shoulder![0] + 40, chair.shoulder![1] - 70]
    expect(hold('chair', sideFigure(chair)).ms).toBeGreaterThan(4500)
    expect(hold('chair', sideFigure(chair)).codes).toEqual([])
    expect(hold('chair', sideFigure(hingeFigure(25, 85))).codes).toEqual(['raise_arms'])
    expect(hold('chair', sideFigure(hingeFigure(0, 0))).ms).toBe(0)
    const dog: Half = { wrist: [850, 640], elbow: [785, 560], shoulder: [720, 480], hip: [600, 330], knee: [510, 480], ankle: [430, 620] }
    expect(hold('downdog', sideFigure(dog)).ms).toBeGreaterThan(4500)
    expect(hold('downdog', sideFigure(dog)).codes).toEqual([])
    expect(hold('downdog', sideFigure(plankFigure(175))).ms).toBe(0)
  })
})
