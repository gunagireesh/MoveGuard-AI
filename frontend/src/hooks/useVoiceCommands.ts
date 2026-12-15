import { useEffect, useRef, useState } from 'react'
import { matchCommand, type Command } from '../features/voice/commands'
import { canListen, isSpeaking, listenContinuously } from '../features/voice/speech'
import { usePerson } from '../features/account/personStore'

export type CommandState = 'off' | 'listening' | 'unsupported' | 'blocked'

/** Listens for short commands while `on`. Ignores what it hears while the app itself is speaking. */
export function useVoiceCommands(on: boolean, onCommand: (c: Command) => void): CommandState {
  const { language } = usePerson()
  const handler = useRef(onCommand)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    handler.current = onCommand
  })
  useEffect(() => {
    if (!on || !canListen()) return
    let spokeAt = 0
    const watch = window.setInterval(() => {
      if (isSpeaking()) spokeAt = Date.now()
    }, 150)
    const stop = listenContinuously(
      (text) => {
        if (isSpeaking() || Date.now() - spokeAt < 900) return
        const c = matchCommand(text, language)
        if (c) handler.current(c)
      },
      () => setBlocked(true),
    )
    return () => {
      window.clearInterval(watch)
      stop?.()
      setBlocked(false)
    }
  }, [on, language])
  return !on ? 'off' : !canListen() ? 'unsupported' : blocked ? 'blocked' : 'listening'
}
