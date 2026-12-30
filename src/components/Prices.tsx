import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesColumn,
  Clock3,
  Fingerprint,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  TrendingUp,
} from 'lucide-react'
import { cheapest, clock, day, daylight, localHour, quarter, slotAt, tomorrow } from '../lib/model.ts'
import type { Area, Position, Slot } from '../lib/model.ts'
import { averageSlot, partColors, parts } from '../lib/pricing.ts'
import type { PricedSlot } from '../lib/pricing.ts'
import { dateText, num, t } from '../lib/i18n.ts'

export const kr = (n?: number) => (n === undefined ? '—' : num(n))
export const ore = (n: number) => `${(n * 100).toFixed(Math.abs(n) < 0.1 ? 1 : 0)} øre`
export function relativeDate(time: number, now: number) {
  return day(time) === day(now)
    ? t('Today')
    : day(time) === tomorrow(now)
      ? t('Tomorrow')
      : dateText(time, { weekday: 'long', day: 'numeric', month: 'long' })
}
export function levels(slots: Slot[]) {
  const sorted = slots.map((s) => s.price).sort((a, b) => a - b)
  const low = sorted[0] ?? 0,
    high = sorted.at(-1) ?? 0
  return (price: number) => ({
    color:
      price < sorted[Math.floor(sorted.length / 3)]!
        ? 'var(--green)'
        : price > sorted[Math.floor((2 * sorted.length) / 3)]!
          ? 'var(--coral)'
          : 'var(--gold)',
    height: high === low ? 0.5 : 0.12 + (0.88 * (price - low)) / (high - low),
  })
}
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// 0 → 1 over `ms` with ease-in-out, restarted when `key` changes. Instantly 1 if motion is reduced or `run` is false.
export function useSweep(run: boolean, key: string, ms = 3200) {
  const [progress, setProgress] = useState(() => (run && !reduced() ? 0 : 1))
  useEffect(() => {
    if (!run || reduced()) {
      setProgress(1)
      return
    }
    setProgress(0)
    let frame = 0
    const begin = performance.now()
    const step = (t: number) => {
      const x = Math.min(1, Math.max(0, (t - begin) / ms))
      setProgress(x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
      if (x < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    // Background tabs pause animation frames; finish anyway.
    const safety = window.setTimeout(() => setProgress(1), ms + 500)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(safety)
    }
  }, [run, key, ms])
  return progress
}

export type Load = 'Low load' | 'High load' | 'Peak load'

// Grid load from the day's own grid-tariff levels: lowest = low, highest = peak.
export function loadOf(slot: PricedSlot, day: PricedSlot[]): Load | undefined {
  const grid = (s: PricedSlot) => parts(s).find((p) => p.key === 'grid')?.amount
  const g = grid(slot)
  const all = day.map(grid).filter((v): v is number => v !== undefined)
  if (g === undefined || !all.length) return
  const low = Math.min(...all),
    high = Math.max(...all)
  if (high - low < 1e-6) return
  return g <= low + 1e-6 ? 'Low load' : g >= high - 1e-6 ? 'Peak load' : 'High load'
}

export function Breakdown({
  slot,
  title,
  load,
  compact,
}: {
  slot: PricedSlot | undefined
  title: ReactNode
  load?: Load | undefined
  compact?: boolean
}) {
  if (!slot) return null
  const items = parts(slot)
  const amount = (k: string) => items.filter((p) => p.key === k).reduce((t, p) => t + p.amount, 0)
  const spotOnly = !slot.extras.length
  const rows: { name: ReactNode; v: number; c: string }[] = [
    { name: t('Spot · excl. VAT'), v: slot.spot, c: partColors.spot },
  ]
  if (!spotOnly) {
    rows.push({
      name: (
        <>
          {t('Grid tariff · excl. VAT')}{' '}
          {load && <span className={`load ${load.split(' ')[0]!.toLowerCase()}`}>{t(load)}</span>}
        </>
      ),
      v: amount('grid'),
      c: partColors.grid,
    })
    rows.push({
      name: t('System & electricity tax · excl. VAT'),
      v: amount('system') + amount('tax'),
      c: partColors.system,
    })
  }
  if (slot.vat) rows.push({ name: t('VAT (25%)'), v: slot.vat, c: partColors.vat })
  if (!spotOnly)
    rows.push({ name: t('Supplier markup · incl. VAT'), v: slot.markup, c: partColors.markup })
  const positive = rows.reduce((t, r) => t + Math.max(0, r.v), 0) || 1
  return (
    <div className={`breakdown${compact ? ' compact' : ''}`}>
      <div className="between">
        <span className="breakdown-title">{title}</span>
        <b className="breakdown-total">
          {kr(slot.price)} <small>{t('kr/kWh')}</small>
        </b>
      </div>
      <div className="stack" aria-hidden="true">
        {rows.map((r, i) => (
          <i key={i} style={{ width: `${(Math.max(0, r.v) / positive) * 100}%`, background: r.c }} />
        ))}
      </div>
      <table>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>
                <i style={{ background: r.c }} />
                {r.name}
              </td>
              <td>{num(r.v)} kr</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>{spotOnly ? t('Market price') : t('Total estimated')}</td>
            <td>{kr(slot.price)} kr/kWh</td>
          </tr>
        </tfoot>
      </table>
      {spotOnly && !compact && (
        <small>
          {t(
            'Grid tariff, Energinet, tax and supplier markup are not included. Connect MitID for your full price.',
          )}
        </small>
      )}
      {slot.spot < 0 && <small>{t('The spot price is negative here. It lowers your total.')}</small>}
    </div>
  )
}

const locations = {
  DK1: { name: 'Aarhus', lat: 56.1629, lon: 10.2039 },
  DK2: { name: 'Copenhagen', lat: 55.6761, lon: 12.5683 },
}
const hourAngle = (hour: number) => hour * 15 - 180
function position(hour: number, radius: number) {
  const angle = (hourAngle(hour) * Math.PI) / 180
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) }
}
function wedge(from: number, to: number, r1: number, r2: number) {
  const a = position(from, r1),
    b = position(from, r2),
    c = position(to, r2),
    d = position(to, r1)
  const large = to - from > 12 ? 1 : 0
  return `M${a.x} ${a.y} L${b.x} ${b.y} A${r2} ${r2} 0 ${large} 1 ${c.x} ${c.y} L${d.x} ${d.y} A${r1} ${r1} 0 ${large} 0 ${a.x} ${a.y}Z`
}

function Dial({
  ticks,
  now,
  today,
  shown,
  aim,
  reset,
  pick,
  highlight,
  center,
  date,
  sweep,
}: {
  ticks: PricedSlot[]
  now: number
  today: boolean
  shown: PricedSlot | undefined
  aim: (time: number | undefined, pin: boolean) => void
  reset: () => void
  highlight: Slot | undefined
  center: Position & { name: string }
  date: string
  pick: number | undefined
  sweep: number
}) {
  const done = sweep >= 1
  const scale = levels(ticks)
  const prices = ticks.map((s) => s.price)
  const low = Math.min(...prices),
    high = Math.max(...prices)
  const length = (p: number) => 10 + (high > low ? (p - low) / (high - low) : 0.5) * 44
  const { rise, set } = daylight(date, center)
  const nowHour = localHour(now)
  const focus = shown && (!today || shown.time !== slotAt(now) || pick !== undefined)
  const hand = !done ? sweep * nowHour : focus ? localHour(shown.time) + 0.125 : nowHour
  const handSlot = !done ? ticks[Math.max(0, Math.min(95, Math.floor(hand * 4)))] : shown
  const tone = handSlot ? scale(handSlot.price).color : 'var(--ink)'
  const best = highlight && done ? localHour(highlight.time) : undefined
  const tag = best !== undefined ? position(best + 0.5, 176) : null
  const readout = !done
    ? clock(handSlot?.time ?? now)
    : !shown
      ? t('No price')
      : !today
        ? `${t('Tomorrow')} ${clock(shown.time)}`
        : shown.time === slotAt(now)
          ? t('Now')
          : `${shown.time < now ? t('Earlier') : t('Later')} · ${clock(shown.time)}`
  const at = (svg: SVGSVGElement, x: number, y: number) => {
    const rect = svg.getBoundingClientRect()
    const dx = x - rect.left - rect.width / 2,
      dy = y - rect.top - rect.height / 2
    if (Math.hypot(dx, dy) < rect.width * 0.2) return
    const index = Math.floor((Math.atan2(dx, -dy) / Math.PI + 1) * 48) % 96
    return ticks.find((t) => Math.round(localHour(t.time) * 4) === index)?.time
  }
  return (
    <svg
      className={`dial${done ? ' settled' : ''}`}
      viewBox="-195 -195 390 390"
      role="slider"
      tabIndex={0}
      aria-label={t('Price clock for the day, noon at the top. Use arrows to inspect quarters.')}
      aria-valuemin={0}
      aria-valuemax={95}
      aria-valuenow={Math.max(
        0,
        ticks.findIndex((t) => t.time === shown?.time),
      )}
      aria-valuetext={`${readout}, ${kr(shown?.price)} kr/kWh`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          reset()
          return
        }
        const delta = ['ArrowRight', 'ArrowUp'].includes(e.key)
          ? 1
          : ['ArrowLeft', 'ArrowDown'].includes(e.key)
            ? -1
            : 0
        if (!delta) return
        e.preventDefault()
        const index = ticks.findIndex((s) => s.time === shown?.time)
        const slot = ticks[(index + delta + ticks.length) % ticks.length]
        if (slot) aim(slot.time, true)
      }}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const dx = e.clientX - rect.left - rect.width / 2,
          dy = e.clientY - rect.top - rect.height / 2
        if (Math.hypot(dx, dy) < rect.width * 0.2) {
          if (focus) reset()
          return
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        const t = at(e.currentTarget, e.clientX, e.clientY)
        if (t !== undefined) aim(t, true)
      }}
      onPointerMove={(e) => {
        if (!done) return
        const t = at(e.currentTarget, e.clientX, e.clientY)
        if (t !== undefined) aim(t, e.currentTarget.hasPointerCapture(e.pointerId))
      }}
      onPointerLeave={() => aim(undefined, false)}
    >
      <defs>
        <radialGradient id="dial-glow">
          <stop offset="35%" stopColor={tone} stopOpacity=".2" />
          <stop offset="100%" stopColor={tone} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r="170" fill="url(#dial-glow)" className="glow" />
      {best !== undefined && (
        <g className="best-wedge">
          <path d={wedge(best, best + 1, 90, 168)} />
        </g>
      )}
      {ticks.map((s, i) => {
        const hour = localHour(s.time)
        const state = !done
          ? hour <= hand
            ? 'lit'
            : 'ghost'
          : today && s.time + quarter <= now
            ? 'past'
            : 'live'
        const active = focus && shown.time === s.time
        return (
          <g
            key={s.time}
            className={`tick ${state}${active ? ' active' : ''}`}
            style={{ '--d': `${Math.max(0, i - Math.floor(nowHour * 4)) * 7}ms` } as CSSProperties}
            transform={`rotate(${hourAngle(hour + 0.125)})`}
          >
            <line
              y1="-97"
              y2={-97 - length(s.price)}
              stroke={scale(s.price).color}
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
        )
      })}
      <circle r="86" className="dial-face" />
      <circle r="86" fill="none" stroke="var(--night)" strokeWidth="3.5" />
      <circle
        r="86"
        fill="none"
        stroke="var(--sun)"
        strokeWidth="4"
        pathLength="24"
        strokeDasharray={`${localHour(set) - localHour(rise)} 24`}
        transform={`rotate(${hourAngle(localHour(rise)) - 90})`}
      />
      <Sun x="-9" y="-76" size={18} color="var(--sun)" fill="var(--sun)" />
      <Moon x="-8" y="58" size={16} color="var(--night)" fill="var(--night)" />
      {[0, 6, 12, 18].map((h) =>
        best !== undefined &&
        Math.min(Math.abs(h - best - 0.5), 24 - Math.abs(h - best - 0.5)) < 1.6 ? null : (
          <text key={h} {...position(h, 178)} dy="5" className="hour">
            {String(h).padStart(2, '0')}
          </text>
        ),
      )}
      <text y="-30" className="readout">
        {readout}
      </text>
      <text className="big-price" y="18" style={{ fill: tone }}>
        {handSlot ? num(handSlot.price) : '—'}
      </text>
      <text y="46" className="readout">
        kr/kWh
      </text>
      <g
        className={`clock-hand${done ? '' : ' moving'}`}
        style={{ transform: `rotate(${hourAngle(hand)}deg)` }}
      >
        <path d="M0 -86 V-160" stroke="var(--hand-outline)" strokeWidth="6" strokeLinecap="round" />
        <path d="M0 -86 V-160" stroke="var(--hand)" strokeWidth="3" strokeLinecap="round" />
        <circle cy="-86" r="8" fill="var(--hand)" stroke="var(--hand-outline)" strokeWidth="3" />
      </g>
      {tag && highlight && (
        <g
          transform={`translate(${Math.max(-160, Math.min(160, tag.x))},${Math.max(-180, Math.min(182, tag.y))})`}
          className="best-tag"
        >
          <rect x="-30" y="-13" width="60" height="26" rx="13" />
          <text y="5">{clock(highlight.time)}</text>
        </g>
      )}
    </svg>
  )
}

function hourly(slots: PricedSlot[]) {
  const result: PricedSlot[] = []
  for (const s of slots) {
    if (s.time % 3600000 !== 0) continue
    const group = slots.filter((p) => p.time >= s.time && p.time < s.time + 3600000)
    const avg = group.length === 4 ? averageSlot(group) : undefined
    if (avg) result.push(avg)
  }
  return result
}
const mean = (slots: Slot[]) => slots.reduce((t, s) => t + s.price, 0) / slots.length

export function Electricity({
  slots,
  area,
  now,
  explain,
}: {
  slots: PricedSlot[]
  area: Area
  now: number
  explain: () => void
}) {
  const [next, setNext] = useState(false)
  const [detail, setDetail] = useState(false)
  const [pinned, setPinned] = useState<number>()
  const [hover, setHover] = useState<number>()
  const date = next ? tomorrow(now) : day(now)
  const prices = slots.filter((s) => day(s.time) === date)
  const bars = detail ? prices : hourly(prices)
  const span = detail ? quarter : 3600000
  const scale = levels(bars)
  const focus = hover ?? pinned
  const current = next ? prices[0] : prices.find((s) => s.time === slotAt(now))
  // One timer drives the clock hand, the bars and the breakdown so they move together.
  // Longer days get a longer sweep, fixed once per mount so the 10 s clock tick doesn't restart it.
  const [ms] = useState(() => 800 + (1800 * localHour(now)) / 24)
  const sweep = useSweep(!next, date, ms)
  const sweeping = sweep < 1
  const handHour = sweep * localHour(now)
  const sweepSlot = sweeping
    ? prices[Math.max(0, Math.min(prices.length - 1, Math.floor(handHour * 4)))]
    : undefined
  const picked = (focus !== undefined && prices.find((s) => s.time === focus)) || current
  const shown = sweepSlot ?? picked
  const shownBar = shown && bars.find((s) => s.time <= shown.time && shown.time < s.time + span)
  const nowBar = next ? -1 : bars.findIndex((s) => s.time <= now && now < s.time + span)
  const upcoming = next ? cheapest(prices, 4, -Infinity) : cheapest(slots, 4, now, now + 12 * 3600000)
  const remaining = next ? prices : prices.filter((s) => s.time + quarter > now)
  const peak = cheapest(
    remaining.map((s) => ({ ...s, price: -s.price })),
    4,
    -Infinity,
  )
  const useDial = prices.length === 96 && new Set(prices.map((t) => clock(t.time))).size === 96
  const aim = (time: number | undefined, pin: boolean) => {
    setHover(pin ? undefined : time)
    if (pin) setPinned(time)
  }
  const backToNow = () => {
    setNext(false)
    setPinned(undefined)
    setHover(undefined)
  }
  const awayFromNow = next || (pinned !== undefined && pinned !== slotAt(now))
  const label = (s: PricedSlot, length: number) =>
    `${clock(s.time)} – ${clock(s.time + length)}${!next && s.time + length <= now ? ' · ' + t('earlier') : ''}`
  return (
    <div className="energy-grid">
      <section className="panel clock-panel">
        <div className="between">
          <h2>
            <Clock3 />
            {next ? t('Tomorrow') : t('Today')}
          </h2>
          <div className="clock-actions">
            {awayFromNow && (
              <button className="now-btn" onClick={backToNow}>
                {t('Back to now')}
              </button>
            )}
            <div className="segment">
              {['Today', 'Tomorrow'].map((name, i) => (
                <button
                  key={name}
                  aria-pressed={next === !!i}
                  onClick={() => {
                    setPinned(undefined)
                    setHover(undefined)
                    setNext(!!i)
                  }}
                >
                  {t(name)}
                </button>
              ))}
            </div>
          </div>
        </div>
        {useDial ? (
          <Dial
            key={date}
            sweep={sweep}
            ticks={prices}
            now={now}
            today={!next}
            shown={picked}
            pick={pinned}
            aim={aim}
            reset={backToNow}
            center={locations[area]}
            date={date}
            highlight={upcoming}
          />
        ) : (
          <div className="no-dial">
            <h1>{kr(shown?.price)}</h1>
            {shown
              ? `${clock(shown.time)} · kr/kWh`
              : t('Prices not published yet. Tomorrow’s usually arrive about 13:00.')}
          </div>
        )}
        <div className="clock-tips">
          {upcoming && (
            <button className="tip-chip good" onClick={() => aim(upcoming.time, true)}>
              <ArrowDownRight size={15} />
              <span>
                {t('Best time')} {next ? '' : t('next 12 h')}
                <b>
                  {day(upcoming.time) === day(now) ? '' : relativeDate(upcoming.time, now) + ' '}
                  {clock(upcoming.time)}–{clock(upcoming.time + 3600000)} · {kr(upcoming.price)} kr
                </b>
              </span>
            </button>
          )}
          {peak && (
            <button className="tip-chip bad" onClick={() => aim(peak.time, true)}>
              <ArrowUpRight size={15} />
              <span>
                {t('Avoid')}
                <b>
                  {clock(peak.time)}–{clock(peak.time + 3600000)} · {kr(-peak.price)} kr
                </b>
              </span>
            </button>
          )}
        </div>
        <p className="hint dial-note">
          <Sunrise size={14} /> {clock(daylight(date, locations[area]).rise)} <Sunset size={14} />{' '}
          {clock(daylight(date, locations[area]).set)} ·{' '}
          {t('Drag or use arrow keys. Longer rays cost more.')}
        </p>
      </section>
      <section className="panel chart-panel">
        <div className="between">
          <h2>
            <ChartNoAxesColumn />
            {t('Daily prices')}
            <small className="avg">
              {t('avg')} {prices.length ? kr(mean(prices)) : '—'} kr
            </small>
          </h2>
          <div className="segment">
            <button aria-pressed={!detail} onClick={() => setDetail(false)}>
              {t('1h')}
            </button>
            <button aria-pressed={detail} onClick={() => setDetail(true)}>
              15m
            </button>
          </div>
        </div>
        {bars.length ? (
          <>
            <div
              className={`bars${detail ? ' fine' : ''}${sweeping ? '' : ' settled'}`}
              key={date + detail}
              onMouseLeave={() => setHover(undefined)}
            >
              {bars.map((s, i) => {
                const { color, height } = scale(s.price)
                const past = !next && s.time + span <= now
                const live = !next && s.time <= now && now < s.time + span
                const active = shownBar?.time === s.time && (focus !== undefined || live || sweeping)
                const ghost = sweeping && localHour(s.time) > handHour
                const fresh = next || s.time > now
                return (
                  <button
                    key={s.time}
                    className={[past && 'past', live && 'live', ghost && 'ghost', fresh && 'fresh']
                      .filter(Boolean)
                      .join(' ')}
                    data-now={t('Now')}
                    style={
                      {
                        '--d': `${Math.max(0, next ? i : i - nowBar) * (detail ? 7 : 28)}ms`,
                      } as CSSProperties
                    }
                    aria-label={`${label(s, span)}, ${kr(s.price)} kr/kWh`}
                    aria-pressed={active}
                    onMouseEnter={() => setHover(s.time)}
                    onFocus={() => setHover(s.time)}
                    onBlur={() => setHover(undefined)}
                    onClick={() => setPinned(pinned === s.time ? undefined : s.time)}
                  >
                    <i style={{ background: color, height: `${height * 100}%` }} />
                  </button>
                )
              })}
            </div>
            <div className="axis">
              {bars
                .filter((_, i) => i % (detail ? 16 : 4) === 0)
                .map((s) => (
                  <span key={s.time}>{clock(s.time)}</span>
                ))}
            </div>
          </>
        ) : (
          <div className="no-dial">
            {t('Waiting for published prices. Tomorrow’s usually arrive about 13:00.')}
          </div>
        )}
        <Breakdown
          slot={shown}
          load={shown ? loadOf(shown, prices) : undefined}
          title={
            shown ? (
              <>
                {t('Breakdown')} · <b>{label(shown, quarter)}</b>
              </>
            ) : (
              t('Breakdown')
            )
          }
        />
        <p className="terms-hint">
          {t('New to these terms?')}{' '}
          <button className="text-link" onClick={explain}>
            {t('See how your price is built')} →
          </button>
        </p>
      </section>
    </div>
  )
}

export type PriceMode = 'spot' | 'meter'
const modes = [
  { id: 'spot', name: 'Spot price', note: 'Market price, no login', icon: TrendingUp },
  { id: 'meter', name: 'My price · MitID', note: 'Your meter’s real tariffs', icon: Fingerprint },
] as const

export function PriceTabs({ mode, select }: { mode: PriceMode; select: (m: PriceMode) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  return (
    <div className="price-tabs" role="tablist" aria-label={t('Price calculation')}>
      {modes.map(({ id, name, note, icon: Icon }, i) => (
        <button
          key={id}
          id={'tab-' + id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          aria-controls="price-view"
          tabIndex={mode === id ? 0 : -1}
          ref={(el) => {
            refs.current[i] = el
          }}
          onClick={() => select(id)}
          onKeyDown={(event) => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - i
            select(modes[next]!.id)
            refs.current[next]?.focus()
          }}
        >
          <Icon size={20} />
          <span>
            {t(name)}
            <small>{t(note)}</small>
          </span>
        </button>
      ))}
    </div>
  )
}

export function SpotOptions({
  vat,
  toggle,
  explain,
}: {
  vat: boolean
  toggle: () => void
  explain: () => void
}) {
  return (
    <div className="basis">
      <div>
        <strong>{vat ? t('Market price including 25% VAT') : t('Wholesale price before VAT')}</strong>
        <p>
          {t(
            'Not your full price: grid tariff, Energinet, electricity tax and supplier markup come on top.',
          )}{' '}
          <button className="text-link" onClick={explain}>
            {t('See how it adds up')}
          </button>
        </p>
      </div>
      <label className="vat-toggle">
        <input type="checkbox" checked={vat} onChange={toggle} /> {t('Include VAT')}
      </label>
    </div>
  )
}
