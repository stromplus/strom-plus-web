import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  ArrowRight,
  BatteryCharging,
  CalendarClock,
  Car,
  Check,
  ChevronDown,
  Clock3,
  CookingPot,
  Flame,
  Lightbulb,
  Microwave,
  Minus,
  Plug,
  Plus,
  Bath,
  Timer,
  Trash2,
  WashingMachine,
  Waves,
  Wind,
  X,
} from 'lucide-react'
import {
  alternatives,
  clock,
  day,
  evNeed,
  finishLimit,
  flexibleRun,
  planRun,
  quarter,
  runAt,
  tomorrow,
} from '../lib/model.ts'
import type { EV, Slot } from '../lib/model.ts'
import { kr, relativeDate } from './Prices.tsx'

const icons = {
  dish: CookingPot,
  wash: WashingMachine,
  dry: Wind,
  car: Car,
  heat: Flame,
  water: Bath,
  oven: Microwave,
  pool: Waves,
  plug: Plug,
}
type IconKey = keyof typeof icons
type Deadline = 'any' | 'tonight' | 'morning' | 'custom'
export type Device = {
  id: string
  name: string
  icon: IconKey
  quarters: number
  kwh: number
  flexible: boolean
  custom: boolean
  deadline: Deadline
  ev?: EV
}
const builtIn: Device[] = [
  {
    id: 'dish',
    name: 'Dishwasher',
    icon: 'dish',
    quarters: 8,
    kwh: 1.2,
    flexible: false,
    custom: false,
    deadline: 'morning',
  },
  {
    id: 'wash',
    name: 'Washing machine',
    icon: 'wash',
    quarters: 6,
    kwh: 0.8,
    flexible: false,
    custom: false,
    deadline: 'any',
  },
  {
    id: 'dry',
    name: 'Tumble dryer',
    icon: 'dry',
    quarters: 4,
    kwh: 2.5,
    flexible: false,
    custom: false,
    deadline: 'any',
  },
  {
    id: 'car',
    name: 'Electric car',
    icon: 'car',
    quarters: 16,
    kwh: 40,
    flexible: true,
    custom: false,
    deadline: 'morning',
    ev: { battery: 60, from: 20, to: 80, charger: 11 },
  },
]
const key = 'stromplus:devices'
const legacyKey = 'prisur:devices'
function withEv(d: Device): Device {
  const need = d.ev && evNeed(d.ev)
  return need ? { ...d, kwh: Math.round(need.kwh * 10) / 10, quarters: need.quarters } : d
}
function load(): Device[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(key) ?? localStorage.getItem(legacyKey) ?? 'null',
    )
    if (
      Array.isArray(stored) &&
      stored.length &&
      stored.every(
        (d) =>
          d &&
          typeof d.id === 'string' &&
          typeof d.name === 'string' &&
          d.icon in icons &&
          Number.isInteger(d.quarters) &&
          d.quarters > 0 &&
          d.kwh > 0,
      )
    )
      return stored.map(withEv)
  } catch {
    /* defaults below */
  }
  return builtIn.map(withEv)
}
function duration(minutes: number) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') || '0 min'
}
const deadlines: Record<Deadline, string> = {
  any: 'Any time',
  tonight: 'By midnight',
  morning: 'Tomorrow 07:00',
  custom: 'Choose time',
}

function plan(device: Device, slots: Slot[], now: number, custom: { day: string; time: string }) {
  const by = device.deadline
  const limit =
    by === 'any'
      ? Infinity
      : finishLimit(
          now,
          by === 'custom' && custom.day === 'today' ? day(now) : tomorrow(now),
          by === 'tonight' ? '00:00' : by === 'morning' ? '07:00' : custom.time,
        )
  if (limit === undefined) return { limit }
  const fixed = planRun(slots, now, device.quarters, limit, device.kwh)
  const flex = device.flexible ? flexibleRun(slots, now, device.quarters, limit, device.kwh) : undefined
  const others = fixed ? alternatives(slots, now, device.quarters, limit, fixed.start) : []
  return { limit, fixed, flex, others }
}

function AddDevice({ add, close }: { add: (d: Device) => void; close: () => void }) {
  const [car, setCar] = useState(true)
  const [ev, setEv] = useState<EV>({ battery: 60, from: 20, to: 80, charger: 11 })
  const [icon, setIcon] = useState<IconKey>('plug')
  const [power, setPower] = useState('2')
  const [minutes, setMinutes] = useState(60)
  const [flexible, setFlexible] = useState(false)
  const need = evNeed(ev)
  const energy = (Number(power) * minutes) / 60
  return (
    <form
      className="panel add-device"
      onSubmit={(e) => {
        e.preventDefault()
        const name = String(new FormData(e.currentTarget).get('name') || '').trim()
        const id = `custom-${Date.now()}`
        if (car && need)
          add({
            id,
            name: name || 'My car',
            icon: 'car',
            ev,
            kwh: 0,
            quarters: 1,
            flexible: true,
            custom: true,
            deadline: 'morning',
          })
        else if (!car && energy > 0)
          add({
            id,
            name: name || 'My device',
            icon,
            kwh: Math.round(energy * 100) / 100,
            quarters: Math.max(1, Math.round(minutes / 15)),
            flexible,
            custom: true,
            deadline: 'any',
          })
      }}
    >
      <div className="between">
        <h2>
          <Plus /> Add a device
        </h2>
        <button type="button" className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <div className="segment wide">
        <button type="button" aria-pressed={car} onClick={() => setCar(true)}>
          <Car size={16} /> Electric car
        </button>
        <button type="button" aria-pressed={!car} onClick={() => setCar(false)}>
          <Plug size={16} /> Other device
        </button>
      </div>
      <label>
        Name
        <input
          name="name"
          maxLength={40}
          placeholder={car ? 'e.g. Tesla Model Y' : 'e.g. Water heater'}
        />
      </label>
      {car ? (
        <>
          <div className="two">
            <label>
              Battery size (kWh)
              <input
                type="number"
                min="10"
                max="200"
                value={ev.battery}
                onChange={(e) => setEv({ ...ev, battery: Number(e.target.value) })}
              />
            </label>
            <label>
              Charger power
              <select
                value={ev.charger}
                onChange={(e) => setEv({ ...ev, charger: Number(e.target.value) })}
              >
                <option value={2.3}>2.3 kW · household socket</option>
                <option value={3.7}>3.7 kW · 1-phase 16 A</option>
                <option value={7.4}>7.4 kW · 1-phase 32 A</option>
                <option value={11}>11 kW · 3-phase 16 A</option>
                <option value={22}>22 kW · 3-phase 32 A</option>
              </select>
            </label>
          </div>
          <Range
            label="Charge now"
            value={ev.from}
            set={(from) => setEv({ ...ev, from: Math.min(from, ev.to - 5) })}
          />
          <Range
            label="Charge to"
            value={ev.to}
            set={(to) => setEv({ ...ev, to: Math.max(to, ev.from + 5) })}
          />
          <p className="preview">
            {need
              ? `≈ ${need.kwh.toFixed(1)} kWh from the grid · ${duration(need.quarters * 15)} of charging`
              : 'Check the numbers'}
          </p>
        </>
      ) : (
        <>
          <div className="icon-pick" role="group" aria-label="Icon">
            {(Object.keys(icons) as IconKey[])
              .filter((k) => k !== 'car')
              .map((k) => {
                const Icon = icons[k]
                return (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={icon === k}
                    aria-label={k}
                    onClick={() => setIcon(k)}
                  >
                    <Icon size={19} />
                  </button>
                )
              })}
          </div>
          <div className="two">
            <label>
              Power (kW)
              <input
                type="number"
                min="0.05"
                step="any"
                value={power}
                onChange={(e) => setPower(e.target.value)}
              />
            </label>
            <label>
              Runs for
              <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {Array.from({ length: 48 }, (_, i) => (i + 1) * 15).map((m) => (
                  <option key={m} value={m}>
                    {duration(m)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={flexible} onChange={(e) => setFlexible(e.target.checked)} />
            It can pause and resume (e.g. water heater, pool pump)
          </label>
          <p className="preview">≈ {energy > 0 ? energy.toFixed(2) : '—'} kWh per run</p>
        </>
      )}
      <button className="primary">
        <Plus size={17} /> Add to my devices
      </button>
    </form>
  )
}

function Range({ label, value, set }: { label: string; value: number; set: (n: number) => void }) {
  return (
    <label className="range">
      <span className="between">
        {label} <b>{value}%</b>
      </span>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value={value}
        style={{ '--v': `${value}%` } as CSSProperties}
        onChange={(e) => set(Number(e.target.value))}
      />
    </label>
  )
}

export function Planner({ slots, now }: { slots: Slot[]; now: number }) {
  const [devices, setDevices] = useState(load)
  const [selected, setSelected] = useState(devices[0]!.id)
  const [adding, setAdding] = useState(false)
  const [custom, setCustom] = useState({ day: 'tomorrow', time: '07:00' })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(devices))
    } catch {
      /* in-memory only */
    }
  }, [devices])
  const device = devices.find((d) => d.id === selected) ?? devices[0]!
  const update = (patch: Partial<Device>) =>
    setDevices((all) => all.map((d) => (d.id === device.id ? withEv({ ...d, ...patch }) : d)))
  const result = plan(device, slots, now, custom)
  const run = result.flex ?? result.fixed
  const start = Math.ceil(now / quarter) * quarter
  const delay = run ? Math.ceil((run.start - now) / 60000) : 0
  const Icon = icons[device.icon]
  const todayPeak = finishLimit(now, day(now), '17:00')
  const peakStart =
    todayPeak !== undefined && todayPeak >= start ? todayPeak : finishLimit(now, tomorrow(now), '17:00')
  const peakRate = peakStart === undefined ? undefined : runAt(slots, peakStart, device.quarters)
  const tips: string[] = []
  if (run?.comparison && run.comparison.saving >= 0.05)
    tips.push(
      `Waiting saves ${kr(run.comparison.saving)} kr (${Math.round((run.comparison.saving / run.comparison.cost) * 100)}%) compared with starting right now.`,
    )
  if (result.flex && result.fixed && result.fixed.cost - result.flex.cost >= 0.05)
    tips.push(
      `Because it can pause, splitting into ${result.flex.windows.length} blocks saves ${kr(result.fixed.cost - result.flex.cost)} kr more than one continuous run.`,
    )
  if (!device.flexible && device.ev)
    tips.push(
      'Turn on “can pause” if your car or charger supports scheduled charging. It usually lowers the cost.',
    )
  if (run && peakRate !== undefined && peakRate * device.kwh - run.cost >= 0.1)
    tips.push(
      `Avoid 17:00–21:00. Running at 17:00 would cost ${kr(peakRate * device.kwh)} kr, ${kr(peakRate * device.kwh - run.cost)} kr more.`,
    )
  if (run && device.deadline === 'any' && run.start - now > 10 * 3600000)
    tips.push(
      `The cheapest time is ${Math.round((run.start - now) / 3600000)} hours away. Need it sooner? Set a deadline.`,
    )
  if (device.ev)
    tips.push(
      'Set this as a schedule in your car’s app or charger. Public chargers set their own price; this plan uses your home price.',
    )
  else if (run && delay > 0) tips.push(`Use the delay-start button: set it to ${duration(delay)}.`)
  const problem = !(device.kwh > 0)
    ? 'Enter the energy used to calculate the cost.'
    : result.limit === undefined
      ? 'Choose a valid finish time in Denmark.'
      : result.limit < start + device.quarters * quarter
        ? 'There isn’t enough time to finish. Choose a later deadline or a shorter run.'
        : 'Not enough published prices yet. Tomorrow’s prices usually arrive about 13:00.'
  const overview = devices.map((d) => ({ d, r: plan(d, slots, now, custom) }))
  return (
    <div className="page planner">
      <div className="page-head">
        <div>
          <span className="eyebrow">Smart planner</span>
          <h1>When should I run it?</h1>
          <p>Choose a device. We find the cheapest time before your deadline using live prices.</p>
        </div>
      </div>
      <div className="plan-grid">
        <section className="panel steps">
          <div>
            <h2>
              <span>1</span>Pick a device
            </h2>
            <div className="appliances">
              {devices.map((d) => {
                const I = icons[d.icon]
                return (
                  <div key={d.id} className="device">
                    <button aria-pressed={d.id === device.id} onClick={() => setSelected(d.id)}>
                      <I size={22} />
                      <span>
                        {d.name}
                        <small>
                          {d.kwh} kWh · {duration(d.quarters * 15)}
                          {d.flexible ? ' · can pause' : ''}
                        </small>
                      </span>
                      {d.id === device.id && <Check size={16} />}
                    </button>
                    {d.custom && (
                      <button
                        className="remove"
                        aria-label={`Remove ${d.name}`}
                        onClick={() => {
                          setDevices((all) => all.filter((x) => x.id !== d.id))
                          if (d.id === device.id) setSelected(devices[0]!.id)
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )
              })}
              <button className="add" onClick={() => setAdding(true)}>
                <Plus size={22} /> Add device
              </button>
            </div>
            {adding && (
              <AddDevice
                close={() => setAdding(false)}
                add={(d) => {
                  const next = withEv(d)
                  setDevices((all) => [...all, next])
                  setSelected(next.id)
                  setAdding(false)
                }}
              />
            )}
          </div>
          <div>
            <h2>
              <span>2</span>
              {device.ev ? 'How much charge do you need?' : 'How long does it run?'}
            </h2>
            {device.ev ? (
              <div className="ev-fields">
                <Range
                  label="Battery now"
                  value={device.ev.from}
                  set={(from) =>
                    update({ ev: { ...device.ev!, from: Math.min(from, device.ev!.to - 5) } })
                  }
                />
                <Range
                  label="Charge to"
                  value={device.ev.to}
                  set={(to) => update({ ev: { ...device.ev!, to: Math.max(to, device.ev!.from + 5) } })}
                />
                <div className="ev-summary">
                  <BatteryCharging size={20} />
                  <span>
                    <b>{device.kwh} kWh</b> · {duration(device.quarters * 15)} at {device.ev.charger} kW
                    · {device.ev.battery} kWh battery
                  </span>
                </div>
              </div>
            ) : (
              <>
                <div className="stepper">
                  <button
                    aria-label="Shorten by 15 minutes"
                    disabled={device.quarters <= 1}
                    onClick={() => update({ quarters: device.quarters - 1 })}
                  >
                    <Minus size={18} />
                  </button>
                  <select
                    aria-label="Run length"
                    value={device.quarters}
                    onChange={(e) => update({ quarters: Number(e.target.value) })}
                  >
                    {Array.from({ length: 48 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {duration((i + 1) * 15)}
                      </option>
                    ))}
                  </select>
                  <button
                    aria-label="Extend by 15 minutes"
                    disabled={device.quarters >= 48}
                    onClick={() => update({ quarters: device.quarters + 1 })}
                  >
                    <Plus size={18} />
                  </button>
                </div>
                <details className="usage">
                  <summary>
                    Energy per run: {device.kwh} kWh · Edit <ChevronDown size={15} />
                  </summary>
                  <label>
                    Energy for one full run (kWh)
                    <input
                      type="number"
                      min=".01"
                      step="any"
                      value={device.kwh}
                      onChange={(e) => update({ kwh: Math.max(0, Number(e.target.value)) })}
                    />
                  </label>
                  <small>
                    Presets are typical values. Your appliance’s energy label is more accurate.
                  </small>
                </details>
              </>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={device.flexible}
                onChange={(e) => update({ flexible: e.target.checked })}
              />
              Can pause and resume (smart charging)
            </label>
          </div>
          <div>
            <h2>
              <span>3</span>When must it be done?
            </h2>
            <div className="deadlines" role="group" aria-label="Finish by">
              {(Object.keys(deadlines) as Deadline[]).map((id) => (
                <button
                  key={id}
                  aria-pressed={device.deadline === id}
                  onClick={() => update({ deadline: id })}
                >
                  {deadlines[id]}
                </button>
              ))}
            </div>
            {device.deadline === 'custom' && (
              <div className="custom-time">
                <select
                  aria-label="Finish day"
                  value={custom.day}
                  onChange={(e) => setCustom({ ...custom, day: e.target.value })}
                >
                  <option value="today">Today</option>
                  <option value="tomorrow">Tomorrow</option>
                </select>
                <input
                  aria-label="Finish time"
                  type="time"
                  required
                  value={custom.time}
                  onChange={(e) => setCustom({ ...custom, time: e.target.value })}
                />
              </div>
            )}
          </div>
        </section>
        <section className="result" aria-live="polite">
          {run ? (
            <>
              <div className="recommendation">
                <div className="result-title">
                  <Icon size={17} /> {result.flex ? 'Cheapest charging plan' : 'Cheapest start'} ·{' '}
                  {device.name}
                </div>
                <div className="schedule">
                  <div>
                    <span>Start · {relativeDate(run.start, now)}</span>
                    <strong>{clock(run.start)}</strong>
                  </div>
                  <ArrowRight size={24} />
                  <div>
                    <span>Done · {relativeDate(run.end, now)}</span>
                    <strong>{clock(run.end)}</strong>
                  </div>
                </div>
                {result.flex && result.flex.windows.length > 1 && (
                  <div className="windows">
                    {result.flex.windows.map((w) => (
                      <span key={w.start}>
                        {clock(w.start)}–{clock(w.end)}
                      </span>
                    ))}
                  </div>
                )}
                <p>
                  <Timer size={18} />
                  {delay > 0 ? `Starts in ${duration(delay)}` : 'Start now'} · {kr(run.cost)} kr total
                </p>
              </div>
              <div className="panel costs">
                <h2>Estimated cost</h2>
                <div className="between">
                  <span>At the recommended time</span>
                  <b>{kr(run.cost)} kr</b>
                </div>
                {run.comparison && (
                  <div className="between">
                    <span>If you start now ({clock(run.comparison.start)})</span>
                    <b>{kr(run.comparison.cost)} kr</b>
                  </div>
                )}
                {run.comparison && run.comparison.saving >= 0.005 && (
                  <div className="savings">You save {kr(run.comparison.saving)} kr</div>
                )}
                <small>
                  {device.kwh} kWh × {kr(run.rate)} kr/kWh average. Uses the price shown on the Prices
                  page.
                </small>
              </div>
              {tips.length > 0 && (
                <div className="panel tips">
                  <h2>
                    <Lightbulb /> Suggestions
                  </h2>
                  <ul>
                    {tips.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              {!result.flex && result.others && result.others.length > 0 && (
                <div className="panel">
                  <h2>
                    <Clock3 /> Other good times
                  </h2>
                  <div className="alts">
                    {result.others.map((o) => (
                      <div key={o.time}>
                        <b>
                          {relativeDate(o.time, now)} {clock(o.time)}
                        </b>
                        <span>{kr(o.price * device.kwh)} kr</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="panel empty" role="status">
              <Clock3 />
              <h2>No plan yet</h2>
              <p>{problem}</p>
              {device.deadline !== 'any' && device.kwh > 0 && (
                <button className="outline" onClick={() => update({ deadline: 'any' })}>
                  Remove deadline
                </button>
              )}
            </div>
          )}
        </section>
      </div>
      <section className="panel overview">
        <h2>
          <CalendarClock /> Today’s plan for all your devices
        </h2>
        <div className="overview-rows">
          {overview.map(({ d, r }) => {
            const p = r.flex ?? r.fixed
            const I = icons[d.icon]
            return (
              <button key={d.id} aria-pressed={d.id === device.id} onClick={() => setSelected(d.id)}>
                <I size={20} />
                <span className="ov-name">
                  {d.name}
                  <small>
                    {d.deadline === 'any'
                      ? 'Any time'
                      : `Done by ${d.deadline === 'tonight' ? 'midnight' : d.deadline === 'morning' ? '07:00' : custom.time}`}
                  </small>
                </span>
                <span className="ov-time">
                  {p
                    ? `${relativeDate(p.start, now)} ${clock(p.start)} → ${clock(p.end)}`
                    : 'No plan yet'}
                </span>
                <b>{p ? `${kr(p.cost)} kr` : '—'}</b>
                <span className="ov-save">
                  {p?.comparison && p.comparison.saving >= 0.05 ? `−${kr(p.comparison.saving)} kr` : ''}
                </span>
              </button>
            )
          })}
        </div>
        <small>
          Each device is planned on its own. Running several at once can raise your peak load.
        </small>
      </section>
    </div>
  )
}
