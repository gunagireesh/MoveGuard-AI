import { useState } from 'react'
import { MapPin, Pencil, Siren, Trash2, UserPlus } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'
import ContactForm from '../components/profile/ContactForm'
import ContactVerification from '../components/profile/ContactVerification'
import { maskPhone } from '../features/profile/phone'
import { DEFAULT_PROFILE, LIMITS, removeContact, updateConsents, updateProfile, updateSettings, useProfile } from '../features/profile/profileStore'
import { getLocation, LOCATION_TEXT } from '../features/emergency/location'
import { clearEmergencyLog, readEmergencyLog } from '../features/emergency/emergencyLog'
import { useEmergency } from '../features/emergency/emergencyContext'
import { clearHistory } from '../features/history/history'
import { clearLastSession } from '../features/session/lastSession'
import { useBackendStatus } from '../lib/useBackendStatus'

export default function Safety() {
  const profile = useProfile()
  const { contact, consents, settings } = profile
  const { status: backend, checked } = useBackendStatus()
  const emergency = useEmergency()
  const [editing, setEditing] = useState(false)
  const [locMsg, setLocMsg] = useState<string | null>(null)
  const [log, setLog] = useState(() => readEmergencyLog())

  const autoSms = backend.sms.available && contact?.verification.status === 'verified'

  const testLocation = async () => {
    setLocMsg('Asking the browser…')
    const r = await getLocation(true)
    setLocMsg(LOCATION_TEXT[r.status] + (r.status === 'ok' ? '. It was not saved or sent anywhere.' : '.'))
  }

  const deleteEverything = () => {
    if (!window.confirm('Delete your name, emergency contact, consents, settings, workout history and emergency log from this device? This cannot be undone.')) return
    updateProfile(() => DEFAULT_PROFILE)
    clearHistory()
    clearLastSession()
    clearEmergencyLog()
    setLog([])
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Safety & Settings"
        title="Emergency contact and consent"
        description="Optional. Set up who MoveGuard may alert if you need help during a workout, and what it may share."
      />

      <Card title="How emergency help works" subtitle="What the app can and cannot do">
        <ul className="bullet-list">
          <li>During a workout, the red SOS button stops the workout and opens emergency options.</li>
          <li>
            If the experimental check-in is on and your body changes quickly from upright to lying still, MoveGuard pauses and asks &quot;Are you okay?&quot; with a {settings.checkInSeconds}-second countdown. You can cancel a false alarm with one tap.
          </li>
          <li>One-tap buttons open your phone dialer for 112 (national emergency) and 108 (ambulance, Tamil Nadu). You press call. MoveGuard never dials by itself and cannot dispatch an ambulance.</li>
          <li>
            Your contact is alerted only if you allowed it below.{' '}
            {!checked
              ? 'Checking the server…'
              : autoSms
                ? backend.sms.test_mode
                  ? 'The server is in TEST MODE: alerts are recorded but no SMS is sent.'
                  : 'Automatic SMS is available for your verified contact (delivery is not guaranteed).'
                : 'Automatic SMS is not available right now (needs a server SMS service and a verified number), so MoveGuard opens your SMS app with the alert filled in and you press Send.'}
          </li>
          <li>The alert says it is an automated MoveGuard AI alert about a possible distress event, not a confirmed injury, with the time and (only if you allow it) a map link.</li>
          <li>Camera images are never stored or sent. Your contact details stay on this device and are sent to the MoveGuard server only to verify the number or send an alert.</li>
        </ul>
      </Card>

      <div className="grid grid--2">
        <Card title="Your name" subtitle="Used only in alert messages, so your contact knows who it is">
          <label className="field">
            <span className="field__label">First name or nickname</span>
            <input
              className="input"
              value={profile.userName}
              maxLength={40}
              onChange={(e) => updateProfile((p) => ({ ...p, userName: e.target.value.replace(/[<>{}]/g, '') }))}
              autoComplete="given-name"
            />
          </label>
        </Card>

        <Card
          title="Emergency contact"
          action={contact && !editing ? <StatusBadge status={contact.verification.status === 'verified' ? 'ready' : 'warning'} label={contact.verification.status === 'verified' ? 'Verified' : 'Not verified'} /> : undefined}
        >
          {editing || !contact ? (
            editing ? (
              <ContactForm existing={contact} onDone={() => setEditing(false)} />
            ) : (
              <div className="em-row">
                <p className="body-text">No emergency contact saved.</p>
                <Button icon={<UserPlus size={16} aria-hidden="true" />} onClick={() => setEditing(true)}>
                  Add contact
                </Button>
              </div>
            )
          ) : (
            <div className="contact-card">
              <p className="contact-card__name">{contact.name}</p>
              <p className="metric__note">
                {contact.relationship} · {maskPhone(contact.phone)}
              </p>
              <ContactVerification contact={contact} userName={profile.userName} backend={backend} />
              <div className="em-row">
                <Button variant="secondary" icon={<Pencil size={16} aria-hidden="true" />} onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  icon={<Trash2 size={16} aria-hidden="true" />}
                  onClick={() => {
                    if (window.confirm(`Remove ${contact.name} as your emergency contact? Your consents for contacting them are withdrawn too.`)) removeContact()
                  }}
                >
                  Remove
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card title="Your consent" subtitle={consents.updatedAt ? `Last changed ${new Date(consents.updatedAt).toLocaleString()}. You can change these at any time.` : 'You can change these at any time.'}>
        <div className="consent-list">
          <label className="toggle toggle--block">
            <input type="checkbox" checked={consents.contactInEmergency} disabled={!contact} onChange={(e) => updateConsents({ contactInEmergency: e.target.checked })} />
            <span>
              <strong>Contact my emergency contact in an emergency.</strong> When I press SOS or answer &quot;I need help&quot;, MoveGuard may alert them.
            </span>
          </label>
          <label className="toggle toggle--block">
            <input type="checkbox" checked={consents.shareLocation} disabled={!contact} onChange={(e) => updateConsents({ shareLocation: e.target.checked })} />
            <span>
              <strong>Share my location in an emergency alert.</strong> The browser asks for your location only at the moment of an alert; it is never tracked.
            </span>
          </label>
          <label className="toggle toggle--block">
            <input
              type="checkbox"
              checked={consents.autoNotifyOnNoResponse}
              disabled={!contact || !consents.contactInEmergency}
              onChange={(e) => updateConsents({ autoNotifyOnNoResponse: e.target.checked })}
            />
            <span>
              <strong>Alert my contact if I don&apos;t answer a safety check-in.</strong> Off by default. The check-in comes from an experimental rule that can give false alarms.
            </span>
          </label>
          <label className="toggle toggle--block">
            <input type="checkbox" checked={consents.shareWorkoutDataWithAI} onChange={(e) => updateConsents({ shareWorkoutDataWithAI: e.target.checked })} />
            <span>
              <strong>Send my workout numbers to the AI assistant</strong> (reps, angles, tracking quality; never camera images) when an AI service is configured.
            </span>
          </label>
          {!contact && <p className="metric__note">Add an emergency contact to turn on the first three.</p>}
          <div className="em-row">
            {consents.shareLocation && (
              <Button variant="secondary" icon={<MapPin size={16} aria-hidden="true" />} onClick={() => void testLocation()}>
                Check location permission
              </Button>
            )}
            <Button variant="ghost" onClick={() => updateConsents({ contactInEmergency: false, shareLocation: false, autoNotifyOnNoResponse: false, shareWorkoutDataWithAI: false })}>
              Withdraw all consent
            </Button>
          </div>
          {locMsg && <p className="metric__note">{locMsg}</p>}
        </div>
      </Card>

      <div className="grid grid--2">
        <Card title="Safety check-in" subtitle="Experimental, unvalidated">
          <div className="form-grid">
            <label className="toggle form-grid__full">
              <input type="checkbox" checked={settings.distressDetection} onChange={(e) => updateSettings({ distressDetection: e.target.checked })} />
              Ask &quot;Are you okay?&quot; if I may have fallen during a workout
            </label>
            <label className="field">
              <span className="field__label">Countdown before the help screen (seconds)</span>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={LIMITS.checkInSeconds[0]}
                max={LIMITS.checkInSeconds[1]}
                value={settings.checkInSeconds}
                onChange={(e) => updateSettings({ checkInSeconds: Number(e.target.value) })}
              />
            </label>
          </div>
        </Card>
        <Card title="Practice" subtitle="See the screens without alerting anyone">
          <p className="body-text">Practice runs never send alerts. The call buttons still open your dialer, so don&apos;t press them.</p>
          <div className="em-row">
            <Button variant="secondary" onClick={() => emergency.startCheckIn('Practice run: this is what the safety check-in looks like.', { practice: true })}>
              Practice the check-in
            </Button>
            <Button variant="secondary" icon={<Siren size={16} aria-hidden="true" />} onClick={() => emergency.openHelp('manual_sos', { practice: true })}>
              Practice SOS
            </Button>
          </div>
        </Card>
      </div>

      <Card
        title="Emergency history"
        subtitle="What happened each time the emergency screen opened (this device only)"
        action={
          <Button variant="ghost" onClick={() => setLog(readEmergencyLog())}>
            Refresh
          </Button>
        }
      >
        {log.length === 0 ? (
          <p className="metric__note">Nothing recorded.</p>
        ) : (
          <ul className="em-history">
            {log.map((e) => (
              <li key={e.at}>
                <p>
                  <strong>{new Date(e.at).toLocaleString()}</strong> · {e.trigger.replace('_', ' ')} · {e.outcome}
                </p>
                <p className="metric__note">{e.actions.join(' → ')}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Your data on this device">
        <p className="body-text">
          Your name, emergency contact, consents, settings, workout history and emergency history are stored in this browser on this device (not encrypted by the app; protected by
          your device and browser). Nothing is stored on the MoveGuard server except short-lived, hashed verification codes. Clearing your browser data also removes them.
        </p>
        <Button variant="ghost" icon={<Trash2 size={16} aria-hidden="true" />} onClick={deleteEverything}>
          Delete all my MoveGuard data on this device
        </Button>
      </Card>
    </div>
  )
}
