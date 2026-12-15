import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPlayback, playVoice, splitForSpeech, stopVoice } from '../voicePlayer'

const played: string[] = []
const spoken: string[] = []
let lastAudio: FakeAudio

class FakeAudio {
  src = ''
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  pause = vi.fn()
  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    lastAudio = this
  }
  play() {
    if (!this.src.startsWith('data:')) played.push(this.src)
    return Promise.resolve()
  }
}

const audioResponse = () => new Response(new Blob(['mp3']), { status: 200, headers: { 'content-type': 'audio/mpeg' } })
const cancel = vi.fn()

beforeEach(() => {
  played.length = 0
  spoken.length = 0
  cancel.mockClear()
  vi.stubGlobal('Audio', FakeAudio)
  const speechSynthesis = { cancel, speak: (u: { text: string }) => spoken.push(u.text) }
  vi.stubGlobal('window', { speechSynthesis })
  vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; constructor(t: string) { this.text = t } })
  URL.createObjectURL = () => 'blob:voice'
  URL.revokeObjectURL = () => undefined
})
afterEach(() => {
  stopVoice()
  vi.unstubAllGlobals()
})

describe('voice player', () => {
  it('sends the exact answer to the server and plays the returned audio', async () => {
    const f = vi.fn().mockResolvedValue(audioResponse())
    vi.stubGlobal('fetch', f)
    const answer = 'You did 8 of 12 reps. Keep going!'
    await playVoice(3, answer, true)
    expect(f.mock.calls[0][0]).toBe('/api/assistant/speak')
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ text: answer, language: 'en' })
    expect(played).toEqual(['blob:voice'])
    expect(getPlayback()).toMatchObject({ id: 3, state: 'playing', engine: 'elevenlabs' })
    expect(spoken).toEqual([])
  })

  it('goes back to idle when the audio ends or is stopped', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => audioResponse()))
    await playVoice(1, 'Hello.', true)
    lastAudio.onended?.()
    expect(getPlayback().state).toBe('idle')
    await playVoice(1, 'Hello.', true)
    stopVoice()
    expect(lastAudio.pause).toHaveBeenCalled()
    expect(getPlayback().state).toBe('idle')
  })

  it('does not start playing if Stop was pressed while loading', async () => {
    let resolve!: (r: Response) => void
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise<Response>((r) => (resolve = r))))
    const p = playVoice(1, 'Hello.', true)
    expect(getPlayback().state).toBe('loading')
    stopVoice()
    resolve(audioResponse())
    await p
    expect(played).toEqual([])
    expect(spoken).toEqual([])
    expect(getPlayback().state).toBe('idle')
  })

  it('falls back to the browser voice when the server voice fails', async () => {
    for (const f of [vi.fn().mockResolvedValue(new Response('{}', { status: 502 })), vi.fn().mockRejectedValue(new TypeError('network'))]) {
      spoken.length = 0
      vi.stubGlobal('fetch', f)
      await playVoice(2, 'Keep your chest up.', true)
      expect(spoken).toEqual(['Keep your chest up.'])
      expect(getPlayback()).toMatchObject({ id: 2, state: 'playing', engine: 'browser' })
    }
    stopVoice()
    expect(cancel).toHaveBeenCalled()
  })

  it('uses the browser voice directly when no server voice is configured', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    await playVoice(2, 'Hi.', false)
    expect(f).not.toHaveBeenCalled()
    expect(spoken).toEqual(['Hi.'])
  })

  it('splits long text without losing words', () => {
    const text = 'One sentence here. '.repeat(40) + 'No final stop'
    const parts = splitForSpeech(text)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.join(' ').split(/\s+/)).toEqual(text.split(/\s+/))
  })
})
