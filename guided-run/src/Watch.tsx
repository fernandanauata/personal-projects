import type { WatchScreen } from './types'

type Props = {
  screen: WatchScreen
  countdown: number | null
  targetPace: number
  distance: number
  hrCap: number
  formatPace: (sec: number) => string
  onGo: () => void
  onPaceAlert: () => void
  onHrAlert: () => void
  onPause: () => void
  onAck: () => void
  onResume: () => void
  onStop: () => void
  onOpenPhone: () => void
}

export function Watch({
  screen,
  countdown,
  targetPace,
  distance,
  hrCap,
  formatPace,
  onGo,
  onPaceAlert,
  onHrAlert,
  onPause,
  onAck,
  onResume,
  onStop,
  onOpenPhone,
}: Props) {
  return (
    <div className="watch-wrap">
      <div className="crown" />
      <div className="crown-btn" />
      <div className="watch">
        <div className="watch-glass">
          {countdown !== null ? (
            <div className="watch-face">
              <div className="eyebrow">Start</div>
              <div className="mega">{countdown === 0 ? 'GO' : countdown}</div>
              <div className="sub">{distance.toFixed(1)} km guided</div>
            </div>
          ) : screen === 'ready' ? (
            <Ready distance={distance} target={formatPace(targetPace)} onGo={onGo} />
          ) : screen === 'live' ? (
            <Live
              target={formatPace(targetPace)}
              onPace={onPaceAlert}
              onHr={onHrAlert}
              onPause={onPause}
            />
          ) : screen === 'pace' ? (
            <PaceAlert current="5:58" target={formatPace(targetPace)} onAck={onAck} />
          ) : screen === 'hr' ? (
            <HrAlert bpm={178} cap={hrCap} onAck={onAck} />
          ) : screen === 'paused' ? (
            <Paused onResume={onResume} onStop={onStop} />
          ) : (
            <Done onOpenPhone={onOpenPhone} />
          )}
        </div>
      </div>
    </div>
  )
}

function Ready({
  distance,
  target,
  onGo,
}: {
  distance: number
  target: string
  onGo: () => void
}) {
  return (
    <div className="watch-face">
      <div className="eyebrow">Guided run</div>
      <div className="mega sm">{distance.toFixed(1)}</div>
      <div className="sub">KM · {target} /km</div>
      <button className="watch-go" onClick={onGo}>
        GO
      </button>
    </div>
  )
}

function Live({
  target,
  onPace,
  onHr,
  onPause,
}: {
  target: string
  onPace: () => void
  onHr: () => void
  onPause: () => void
}) {
  const progress = 2.41 / 5
  const c = 2 * Math.PI * 88
  return (
    <div className="watch-face">
      <button className="metric" onClick={onPause} aria-label="Elapsed time, pause" style={{ minHeight: 36 }}>
        <div className="k">Time</div>
        <div className="v" style={{ fontSize: 20 }}>
          13:22
        </div>
      </button>
      <div className="ring-wrap">
        <svg viewBox="0 0 210 210" aria-hidden="true">
          <circle cx="105" cy="105" r="88" fill="none" stroke="#1c1e24" strokeWidth="10" />
          <circle
            cx="105"
            cy="105"
            r="88"
            fill="none"
            stroke="#c8ff3e"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${c * progress} ${c}`}
          />
        </svg>
        <div className="ring-center">
          <button className="metric hero" onClick={onPace} aria-label="Current pace">
            <div className="k">Pace · {target}</div>
            <div className="v">5:32</div>
          </button>
        </div>
      </div>
      <div className="metrics">
        <button className="metric" onClick={onHr} aria-label="Heart rate">
          <div className="k">HR</div>
          <div className="v">148</div>
        </button>
        <button className="metric" aria-label="Distance">
          <div className="k">KM</div>
          <div className="v">2.41</div>
        </button>
      </div>
    </div>
  )
}

function PaceAlert({
  current,
  target,
  onAck,
}: {
  current: string
  target: string
  onAck: () => void
}) {
  return (
    <div className="watch-face alert-pace">
      <div className="eyebrow">Behind pace</div>
      <div className="mega sm">{current}</div>
      <div className="delta behind">+28s vs {target}</div>
      <div className="sub">Pick it up when you can</div>
      <button className="watch-ack" onClick={onAck}>
        GOT IT
      </button>
    </div>
  )
}

function HrAlert({ bpm, cap, onAck }: { bpm: number; cap: number; onAck: () => void }) {
  return (
    <div className="watch-face alert-hr">
      <div className="eyebrow">High heart rate</div>
      <div className="mega sm">{bpm}</div>
      <div className="delta hot">Cap {cap} bpm</div>
      <div className="sub">Ease off · stay in control</div>
      <button className="watch-ack" onClick={onAck}>
        OK
      </button>
    </div>
  )
}

function Paused({ onResume, onStop }: { onResume: () => void; onStop: () => void }) {
  return (
    <div className="watch-face paused">
      <div className="eyebrow">Paused</div>
      <div className="mega sm">13:22</div>
      <div className="sub">2.41 km</div>
      <div className="pair">
        <button className="danger" onClick={onStop}>
          STOP
        </button>
        <button className="watch-resume" onClick={onResume}>
          RESUME
        </button>
      </div>
    </div>
  )
}

function Done({ onOpenPhone }: { onOpenPhone: () => void }) {
  return (
    <div className="watch-face">
      <div className="eyebrow">Run complete</div>
      <div className="mega sm">5.00</div>
      <div className="sub">KM · 27:41</div>
      <div className="metrics" style={{ marginTop: 12 }}>
        <div className="metric">
          <div className="k">Avg</div>
          <div className="v">5:32</div>
        </div>
        <div className="metric">
          <div className="k">HR</div>
          <div className="v">152</div>
        </div>
      </div>
      <button className="watch-go" onClick={onOpenPhone} style={{ marginTop: 10 }}>
        REVIEW
      </button>
    </div>
  )
}
