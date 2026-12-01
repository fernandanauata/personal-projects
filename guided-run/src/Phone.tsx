import { useState } from 'react'
import type { PhoneScreen } from './types'

type Props = {
  screen: PhoneScreen
  targetPace: number
  distance: number
  hrCap: number
  formatPace: (sec: number) => string
  onTargetPace: (sec: number) => void
  onDistance: (km: number) => void
  onHrCap: (bpm: number) => void
  onSendToWatch: () => void
}

export function Phone(props: Props) {
  return (
    <div className="phone">
      <div className="notch">
        <span>9:41</span>
        <span>Stride</span>
        <span>100%</span>
      </div>
      <div className="phone-body">{props.screen === 'setup' ? <Setup {...props} /> : <Review />}</div>
    </div>
  )
}

function Setup({
  targetPace,
  distance,
  hrCap,
  formatPace,
  onTargetPace,
  onDistance,
  onHrCap,
  onSendToWatch,
}: Props) {
  const [route, setRoute] = useState<'riverside' | 'distance'>('riverside')
  return (
    <>
      <h1>5K guided run</h1>
      <p className="lede">Set the session on the phone. The watch keeps only what you need in motion.</p>

      <div className="card">
        <div className="label">Distance</div>
        <div className="chips">
          {[3, 5, 10].map((km) => (
            <button key={km} className={distance === km ? 'on' : ''} onClick={() => onDistance(km)}>
              {km} km
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="label">Target pace /km</div>
        <div className="pace-row">
          <button className="stepper" onClick={() => onTargetPace(Math.max(240, targetPace - 5))}>
            −
          </button>
          <div className="pace-val">{formatPace(targetPace)}</div>
          <button className="stepper" onClick={() => onTargetPace(Math.min(480, targetPace + 5))}>
            +
          </button>
        </div>
      </div>

      <div className="card">
        <div className="label">Route</div>
        <div className="chips">
          <button className={route === 'riverside' ? 'on' : ''} onClick={() => setRoute('riverside')}>
            Riverside loop
          </button>
          <button className={route === 'distance' ? 'on' : ''} onClick={() => setRoute('distance')}>
            Distance only
          </button>
        </div>
      </div>

      <div className="card">
        <div className="label">Heart rate cap · {hrCap} bpm</div>
        <div className="zones">
          {[
            { z: 'Z1', bpm: 130 },
            { z: 'Z2', bpm: 145 },
            { z: 'Z3', bpm: 155 },
            { z: 'Z4', bpm: 165 },
            { z: 'Z5', bpm: 180 },
          ].map((row) => (
            <button
              key={row.z}
              className={`zone ${row.z.toLowerCase()} ${hrCap === row.bpm ? 'on' : ''}`}
              onClick={() => onHrCap(row.bpm)}
            >
              {row.z}
            </button>
          ))}
        </div>
      </div>

      <button className="primary" onClick={onSendToWatch}>
        Send to watch
      </button>
    </>
  )
}

function Review() {
  const splits = [
    { km: 1, pace: '5:28', w: 88 },
    { km: 2, pace: '5:31', w: 90 },
    { km: 3, pace: '5:47', w: 100, warn: true },
    { km: 4, pace: '5:29', w: 89 },
    { km: 5, pace: '5:26', w: 86 },
  ]

  return (
    <>
      <h1>Riverside 5K</h1>
      <p className="lede">Steady until km 3. You recovered the target after the pace nudge.</p>

      <div className="stat-grid">
        <div className="stat">
          <div className="k">Time</div>
          <div className="v">27:41</div>
        </div>
        <div className="stat">
          <div className="k">Avg pace</div>
          <div className="v">5:32</div>
        </div>
        <div className="stat">
          <div className="k">Avg HR</div>
          <div className="v">152</div>
        </div>
        <div className="stat">
          <div className="k">Cadence</div>
          <div className="v">172</div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="label">Pace vs target</div>
        <svg className="graph" viewBox="0 0 320 120" aria-hidden="true">
          <line x1="16" y1="70" x2="304" y2="70" stroke="#3a3d44" strokeDasharray="4 6" />
          <polyline
            fill="none"
            stroke="#c8ff3e"
            strokeWidth="3"
            points="16,62 80,68 144,96 208,64 272,58 304,54"
          />
          <circle cx="144" cy="96" r="5" fill="#ffb020" />
        </svg>
      </div>

      <div className="card">
        <div className="label">Splits</div>
        <div className="splits">
          {splits.map((s) => (
            <div className="split" key={s.km}>
              <span>{s.km}</span>
              <div className={`bar ${s.warn ? 'warn' : ''}`}>
                <i style={{ width: `${s.w}%` }} />
              </div>
              <strong>{s.pace}</strong>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="label">Alerts</div>
        <ul className="alerts">
          <li>
            <span>
              <span className="tag pace">Pace</span> · 2.9 km
            </span>
            <span>5:58 · acknowledged</span>
          </li>
          <li>
            <span>
              <span className="tag hr">HR</span> · 3.4 km
            </span>
            <span>178 bpm · eased off</span>
          </li>
        </ul>
      </div>
    </>
  )
}
