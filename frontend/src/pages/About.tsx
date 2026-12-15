import { Link } from 'react-router-dom'
import BackLink from '../components/ui/BackLink'
import Disclaimer from '../components/ui/Disclaimer'
import { APP } from '../config/app'
import { EXERCISES } from '../features/exercises/registry'
import { EXERCISE_IDS } from '../features/exercises/types'
import { useT } from '../i18n'

/** Open to everyone, also without signing in. English. */
export default function About() {
  const t = useT()
  return (
    <div className="page page--narrow" lang="en">
      <BackLink to="/" />
      <div>
        <h1 className="h1">{APP.name}</h1>
        <p className="lead">{APP.tagline}. Built for {APP.event}: Catching Injuries Before They Happen.</p>
      </div>
      <section className="card card--light stack">
        <h2 className="h2">What it is, and is not</h2>
        <ul className="bullet-list">
          <li>It counts repetitions or time and points out movement patterns the camera can measure.</li>
          <li>It is not a medical device. It does not diagnose, and it does not replace a doctor or physiotherapist.</li>
          <li>The limits it uses are fixed rules. They have not been validated in a clinical study.</li>
        </ul>
      </section>
      <section className="card card--light stack">
        <h2 className="h2">What the camera can and cannot see</h2>
        {EXERCISE_IDS.map((id) => (
          <details key={id} className="fold fold--plain">
            <summary>{t(`ex.${id}`)}</summary>
            <p className="field__label">Measures</p>
            <ul className="bullet-list">{EXERCISES[id].measures.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="field__label">Cannot see</p>
            <ul className="bullet-list">{EXERCISES[id].limits.map((m) => <li key={m}>{m}</li>)}</ul>
          </details>
        ))}
        <Link to="/analysis" className="link">How the squat checks work</Link>
      </section>
      <section className="card card--light stack">
        <h2 className="h2">Privacy</h2>
        <ul className="bullet-list">
          <li>Video is analysed on this device and never saved or uploaded.</li>
          <li>Saved workouts contain numbers and your own notes. They stay on this device, or in your account if you sign in.</li>
          <li>Questions to the coach go to the AI service set up on the server. Your workout numbers go with them only if you allow it.</li>
          <li>Voice input uses your browser's speech service, which may send the sound to its maker.</li>
        </ul>
      </section>
      <Disclaimer />
    </div>
  )
}
