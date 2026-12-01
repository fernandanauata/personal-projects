import { useMemo, useState } from 'react'
import { Phone } from './Phone'
import { Watch } from './Watch'
import type { DeviceView, PhoneScreen, WatchScreen } from './types'
import './App.css'

const WATCH_ITEMS: { id: WatchScreen; title: string; note: string }[] = [
  { id: 'ready', title: 'Ready', note: 'Pre-run countdown' },
  { id: 'live', title: 'Live run', note: 'Pace, HR, distance' },
  { id: 'pace', title: 'Pace alert', note: 'Behind target' },
  { id: 'hr', title: 'Heart rate alert', note: 'Above safe cap' },
  { id: 'paused', title: 'Paused', note: 'Interval / hold' },
  { id: 'done', title: 'Complete', note: 'Glanceable summary' },
]

const PHONE_ITEMS: { id: PhoneScreen; title: string; note: string }[] = [
  { id: 'setup', title: 'Pre-run setup', note: 'Pace, distance, zones' },
  { id: 'review', title: 'Post-run review', note: 'Splits and alerts' },
]

function formatPace(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function App() {
  const [device, setDevice] = useState<DeviceView>('together')
  const [watch, setWatch] = useState<WatchScreen>('ready')
  const [phone, setPhone] = useState<PhoneScreen>('setup')
  const [targetPace, setTargetPace] = useState(330)
  const [distance, setDistance] = useState(5)
  const [hrCap, setHrCap] = useState(165)
  const [countdown, setCountdown] = useState<number | null>(null)

  const hint = useMemo(() => {
    if (device !== 'phone') {
      if (countdown !== null) return 'Countdown is running — the live dashboard opens at zero.'
      if (watch === 'ready') return 'Tap GO on the watch to start a 3–2–1 countdown.'
      if (watch === 'live')
        return 'Tap PACE or HR to trigger an alert. Tap TIME to pause.'
      if (watch === 'pace' || watch === 'hr') return 'Acknowledge the alert to return to the live dashboard.'
      if (watch === 'paused') return 'Resume the session, or stop to jump to the summary.'
      if (watch === 'done') return 'Open the phone review for splits, zones, and alert history.'
    }
    return phone === 'setup'
      ? 'Adjust target pace and heart-rate cap — they sync to the watch.'
      : 'This is the depth surface: splits, pace graph, and what interrupted you.'
  }, [device, watch, phone])

  function startCountdown() {
    setCountdown(3)
    const tick = (n: number) => {
      if (n <= 0) {
        setCountdown(null)
        setWatch('live')
        return
      }
      setCountdown(n)
      window.setTimeout(() => tick(n - 1), 700)
    }
    window.setTimeout(() => tick(2), 700)
  }

  return (
    <div className="studio">
      <header className="studio-bar">
        <div className="brand">
          <strong>Stride</strong>
          <span>Guided 5K · watch-first</span>
        </div>
        <div className="seg" role="tablist" aria-label="Device">
          <button className={device === 'watch' ? 'on' : ''} onClick={() => setDevice('watch')}>
            Watch
          </button>
          <button className={device === 'phone' ? 'on' : ''} onClick={() => setDevice('phone')}>
            Phone
          </button>
          <button
            className={device === 'together' ? 'on' : ''}
            onClick={() => setDevice('together')}
          >
            Together
          </button>
        </div>
      </header>

      <div className="studio-main">
        <nav className="rail" aria-label="Screens">
          <h2>Watch</h2>
          {WATCH_ITEMS.map((item) => (
            <button
              key={item.id}
              className={watch === item.id ? 'on' : ''}
              onClick={() => {
                setDevice(device === 'phone' ? 'watch' : device)
                setWatch(item.id)
                setCountdown(null)
              }}
            >
              {item.title}
              <small>{item.note}</small>
            </button>
          ))}
          <h2 style={{ marginTop: 18 }}>Phone</h2>
          {PHONE_ITEMS.map((item) => (
            <button
              key={item.id}
              className={phone === item.id ? 'on' : ''}
              onClick={() => {
                setDevice(device === 'watch' ? 'phone' : device)
                setPhone(item.id)
              }}
            >
              {item.title}
              <small>{item.note}</small>
            </button>
          ))}
        </nav>

        <main className="stage">
          <div className="devices">
            {device !== 'phone' && (
              <Watch
                screen={watch}
                countdown={countdown}
                targetPace={targetPace}
                distance={distance}
                hrCap={hrCap}
                formatPace={formatPace}
                onGo={startCountdown}
                onPaceAlert={() => setWatch('pace')}
                onHrAlert={() => setWatch('hr')}
                onPause={() => setWatch('paused')}
                onAck={() => setWatch('live')}
                onResume={() => setWatch('live')}
                onStop={() => {
                  setWatch('done')
                  setPhone('review')
                }}
                onOpenPhone={() => {
                  setPhone('review')
                  setDevice('together')
                }}
              />
            )}
            {device !== 'watch' && (
              <Phone
                screen={phone}
                targetPace={targetPace}
                distance={distance}
                hrCap={hrCap}
                formatPace={formatPace}
                onTargetPace={setTargetPace}
                onDistance={setDistance}
                onHrCap={setHrCap}
                onSendToWatch={() => {
                  setWatch('ready')
                  setDevice('together')
                }}
              />
            )}
          </div>
          <p className="hint">{hint}</p>
        </main>
      </div>
    </div>
  )
}
