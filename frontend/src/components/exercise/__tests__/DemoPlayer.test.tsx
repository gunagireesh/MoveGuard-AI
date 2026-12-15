import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DEMOS } from '../../../features/exercises/demoCatalog'
import DemoPlayer from '../DemoPlayer'

describe('DemoPlayer with no clip supplied', () => {
  const html = renderToStaticMarkup(<DemoPlayer demo={DEMOS.squat} name="Squat" />)

  it('renders no video element and no file request', () => {
    expect(html).not.toContain('<video')
    expect(html).not.toContain('.mp4')
  })

  it('shows the missing-clip notice', () => {
    expect(html).toContain('Demonstration video not added yet')
  })
})
