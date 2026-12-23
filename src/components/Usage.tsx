import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  ChartColumnBig,
  CircleHelp,
  Clock3,
  Lightbulb,
  LoaderCircle,
  PieChart,
  Receipt,
} from 'lucide-react'
import { day } from '../lib/model.ts'
import type { Area, Slot } from '../lib/model.ts'
import { costHours, historyPricing, months, profile, total, years } from '../lib/usage.ts'
import type { Bucket, Supplier } from '../lib/usage.ts'
import type { Link } from './Connect.tsx'
import { dateText, locale, num, t, tx } from '../lib/i18n.ts'

const nf = (n: number, digits = 0) =>
  n.toLocaleString(locale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
const kwh = (n: number) => `${nf(n, n < 100 ? 1 : 0)} kWh`
const kr = (n: number) => `${nf(n, n < 100 ? 2 : 0)} kr`
const monthName = {
  format: (ms: number) => dateText(ms, { month: 'short', timeZone: 'UTC' }),
}
const monthLong = {
  format: (ms: number) => dateText(ms, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
}
const levelNames = ['Cheap', 'Normal', 'Expensive']
const levelColors = ['var(--green)', 'var(--gold)', 'var(--coral)']

function label(b: Bucket, by: 'month' | 'year') {
  return by === 'year' ? b.key : monthLong.format(b.start)
}

function LevelBar({ b }: { b: Bucket }) {
  const sum = b.levels.reduce((a, c) => a + c, 0) || 1
  return (
    <div className="level-bar" aria-hidden="true">
      {b.levels.map((v, i) => (
        <i key={i} style={{ width: `${(v / sum) * 100}%`, background: levelColors[i] }} />
      ))}
    </div>
  )
}

function Stacked({
  list,
  by,
  unit,
  selected,
  select,
}: {
  list: Bucket[]
  by: 'month' | 'year'
  unit: 'kwh' | 'kr'
  selected: string | undefined
  select: (key: string | undefined) => void
}) {
  const value = (b: Bucket) => (unit === 'kwh' ? b.kwh : b.cost + b.fixed)
  const high = Math.max(...list.map(value), 0.001)
  const step = Math.pow(10, Math.floor(Math.log10(high)))
  const top = Math.ceil(high / step) * step
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top)
  const current = day(Date.now()).slice(0, by === 'year' ? 4 : 7)
  return (
    <div className="stacked">
      <div className="y-axis">
        {ticks.map((t) => (
          <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>
            {nf(t)}
          </span>
        ))}
      </div>
      <div className="stacked-bars" style={{ gridTemplateColumns: `repeat(${list.length}, 1fr)` }}>
        {ticks.map((t) => (
          <hr key={t} style={{ bottom: `${(t / top) * 100}%` }} />
        ))}
        {list.map((b, i) => {
          const v = value(b)
          const parts =
            unit === 'kwh'
              ? b.priced
                ? b.levels.map((x) => x + ((b.kwh - b.priced) * x) / b.priced)
                : [0, 0, 0]
              : [...b.levelCost.map((x) => x), b.fixed]
          const plain = unit === 'kwh' && !b.priced
          return (
            <button
              key={b.key}
              className={`${selected && selected !== b.key ? 'dim' : ''}${b.key === current ? ' now' : ''}`}
              style={{ '--i': i } as CSSProperties}
              aria-pressed={selected === b.key}
              aria-label={`${label(b, by)}: ${unit === 'kwh' ? kwh(v) : kr(v)}`}
              onClick={() => select(selected === b.key ? undefined : b.key)}
            >
              <span className="bar-value">{nf(v)}</span>
              <span className="bar-stack" style={{ height: `${(v / top) * 100}%` }}>
                {plain ? (
                  <i style={{ flex: 1, background: 'var(--c-spot)' }} />
                ) : (
                  parts.map((p, j) => (
                    <i
                      key={j}
                      style={{
                        flex: p,
                        background: j < 3 ? levelColors[j] : 'var(--muted)',
                      }}
                    />
                  ))
                )}
              </span>
              <span className="bar-label">
                {by === 'year' ? b.key : monthName.format(b.start)}
                {b.months < 0.97 && by === 'month' && <small>{t('so far')}</small>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// How much of the use fell in each day's cheap, normal and expensive third, and what moving it would save.
function LevelSplit({ b }: { b: Bucket }) {
  const avg = b.levels.map((k, i) => (k > 0 ? b.levelCost[i]! / k : 0))
  const saving = b.levels[0]! > 0 ? b.levels[2]! * (avg[2]! - avg[0]!) : 0
  return (
    <div className="level-split">
      <p className="level-why">
        <CircleHelp size={14} />
        {tx(
          'Every day is split into three by price: its cheapest hours, the middle ones and its most expensive hours. This is how your electricity fell into each.',
          'Hver dag deles i tre efter pris: dagens billigste timer, de mellemste og de dyreste. Sådan fordelte dit forbrug sig.',
        )}
      </p>
      <ul>
        {levelNames.map((n, i) => (
          <li key={n} style={{ '--c': levelColors[i] } as CSSProperties}>
            <span className="lv-name">
              <i />
              {tx(`${n} hours`, ['Billige timer', 'Normale timer', 'Dyre timer'][i]!)}
            </span>
            <b>{kwh(b.levels[i]!)}</b>
            <span className="lv-share">{Math.round((b.levels[i]! / b.priced) * 100)}%</span>
            <b>{kr(b.levelCost[i]!)}</b>
            <span className="lv-avg">{num(avg[i]!)} kr/kWh</span>
          </li>
        ))}
      </ul>
      {saving > 1 && (
        <p className="level-tip">
          <Lightbulb size={15} />
          <span>
            {tx('Had your', 'Hvis dine')} <b>{kwh(b.levels[2]!)}</b>{' '}
            {tx(
              'in expensive hours been used in cheap hours, you would have saved up to about',
              'i dyre timer var brugt i billige timer, havde du sparet op til omkring',
            )}{' '}
            <b>{kr(saving)}</b>.
          </span>
        </p>
      )}
    </div>
  )
}

function Money({ b, period }: { b: Bucket; period: string }) {
  const rows = [
    {
      name: t('Electricity'),
      sub: t('spot price incl. VAT'),
      v: b.spot,
      c: 'var(--c-spot)',
    },
    {
      name: t('Grid & tax'),
      sub: t('tariffs, Energinet, elafgift'),
      v: b.grid,
      c: 'var(--c-grid)',
    },
    {
      name: t('Supplier add-on'),
      sub: t('tillæg per kWh'),
      v: b.supplier,
      c: 'var(--c-markup)',
    },
    {
      name: t('Fixed fees'),
      sub: t('subscriptions'),
      v: b.fixed,
      c: 'var(--muted)',
    },
  ].filter((r) => r.v > 0.005)
  const sum = rows.reduce((t, r) => t + r.v, 0) || 1
  return (
    <section className="panel money">
      <h2>
        <PieChart /> {t('Where the money went')} <small className="period">({period})</small>
      </h2>
      <div className="stack big" aria-hidden="true">
        {rows.map((r) => (
          <i key={r.name} style={{ width: `${(r.v / sum) * 100}%`, background: r.c }} />
        ))}
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.name}>
            <i style={{ background: r.c }} />
            <span>
              <b>{r.name}</b> <small>{r.sub}</small>
            </span>
            <strong>{kr(r.v)}</strong>
            <em>{Math.round((r.v / sum) * 100)}%</em>
          </li>
        ))}
      </ul>
      <div className="money-total">
        <span>{t('Total with fixed fees')}</span>
        <strong>{kr(sum)}</strong>
      </div>
      {b.priced < b.kwh - 0.5 && (
        <small>
          {t('{kwh} had no matching spot prices and isn’t costed.', {
            kwh: kwh(b.kwh - b.priced),
          })}
        </small>
      )}
    </section>
  )
}

export function UsageDashboard({
  link,
  history,
  area,
  supplier,
}: {
  link: Link
  history: Slot[] | undefined
  area: Area
  supplier: Supplier
}) {
  const [by, setBy] = useState<'month' | 'year'>('month')
  const [unit, setUnit] = useState<'kwh' | 'kr'>('kwh')
  const [selected, setSelected] = useState<string>()
  const monthList = useMemo(() => {
    const pricing = historyPricing(link.tariffs, area, supplier.markup)
    const { hours, unpriced } = history
      ? costHours(link.hourly, history, pricing)
      : { hours: [], unpriced: link.hourly }
    return months(hours, unpriced, link.monthly, link.fixed, supplier).slice(-13)
  }, [link, history, area, supplier])
  const list = by === 'month' ? monthList : years(monthList)
  const shown = list.find((b) => b.key === selected) ?? total(list)
  const cheap = shown.priced ? shown.levels[0]! / shown.priced : 0
  const avg = shown.priced ? (shown.spot + shown.grid + shown.supplier) / shown.priced : undefined
  const day24 = useMemo(() => profile(link.hourly), [link.hourly])
  const busiest = day24.hours.indexOf(Math.max(...day24.hours))
  const peakMax = Math.max(...day24.hours, 0.001)
  const loading = !history && link.hourly.length > 0
  const span = Math.round(shown.months)
  const spanText = tx(`${span} months`, `${span} måneder`)
  const period = selected
    ? by === 'year'
      ? `${label(shown, by)} · ${spanText}`
      : label(shown, by)
    : tx(`last ${span} months`, `seneste ${span} måneder`)
  return (
    <div className="usage-main">
      <section className="panel total-card">
        <div className="between">
          <span className="eyebrow">
            {selected
              ? label(shown, by)
              : by === 'month'
                ? t('Last {n} months', { n: list.length })
                : t('All years')}
          </span>
          {selected && (
            <button className="link" onClick={() => setSelected(undefined)}>
              {t('Show all')}
            </button>
          )}
        </div>
        <div className="total-figures">
          <strong>{kwh(shown.kwh)}</strong>
          <span>{shown.priced ? kr(shown.cost + shown.fixed) : loading ? '…' : '—'}</span>
        </div>
        <LevelBar b={shown} />
        <p>
          {loading ? (
            <>
              <LoaderCircle size={14} className="spin" />{' '}
              {t('Pricing your hours with historic spot prices…')}
            </>
          ) : shown.priced ? (
            <>
              <b>{Math.round(cheap * 100)}%</b> {t('at cheap hours · avg')}{' '}
              <b>{avg === undefined ? '—' : num(avg)} kr/kWh</b>
            </>
          ) : (
            t('No hourly prices for this period yet.')
          )}
        </p>
        {shown.priced > 0 && <LevelSplit b={shown} />}
      </section>

      <section className="panel">
        <div className="between wrap">
          <h2>
            <ChartColumnBig /> {by === 'month' ? t('By month') : t('By year')}
          </h2>
          <div className="toggles">
            <div className="segment">
              {(['month', 'year'] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={by === v}
                  onClick={() => {
                    setBy(v)
                    setSelected(undefined)
                  }}
                >
                  {v === 'month' ? t('Months') : t('Years')}
                </button>
              ))}
            </div>
            <div className="segment">
              {(['kwh', 'kr'] as const).map((v) => (
                <button key={v} aria-pressed={unit === v} onClick={() => setUnit(v)}>
                  {v === 'kwh' ? 'kWh' : 'kr'}
                </button>
              ))}
            </div>
          </div>
        </div>
        {list.length ? (
          <Stacked list={list} by={by} unit={unit} selected={selected} select={setSelected} />
        ) : (
          <p className="empty-note">{t('Eloverblik returned no consumption for this meter yet.')}</p>
        )}
        <small>
          {unit === 'kr' ? t('Grey = fixed fees.') + ' ' : ''}
          {by === 'month' ? t('Tap a bar to see that month.') : t('Tap a bar to see that year.')}
        </small>
      </section>

      <Money b={shown} period={period} />

      <section className="panel month-table">
        <h2>
          <Receipt /> {by === 'month' ? t('Month by month') : t('Year by year')}
        </h2>
        <div className="table-head">
          <span>{by === 'month' ? t('Month') : t('Year')}</span>
          <span>{t('Used')}</span>
          <span>{t('Cost')}</span>
          <span>{t('Avg price')}</span>
        </div>
        {[...list].reverse().map((b) => (
          <button
            key={b.key}
            aria-pressed={selected === b.key}
            onClick={() => setSelected(selected === b.key ? undefined : b.key)}
          >
            <span>
              <b>{label(b, by)}</b>
              <LevelBar b={b} />
            </span>
            <span>{kwh(b.kwh)}</span>
            <span>{b.priced ? kr(b.cost + b.fixed) : '—'}</span>
            <span>{b.priced ? `${num(b.cost / b.priced)} kr` : '—'}</span>
          </button>
        ))}
      </section>

      <section className="panel day-card">
        <h2>
          <Clock3 /> {t('Your typical day')} <small>{t('last 30 days')}</small>
        </h2>
        <div className="day-bars">
          {day24.hours.map((v, h) => (
            <div
              key={h}
              className={h >= 17 && h < 21 ? 'peak' : h < 6 ? 'night' : ''}
              title={`${h}:00 · ${v.toFixed(2)} kWh`}
            >
              <i
                style={
                  {
                    height: `${Math.max(3, (v / peakMax) * 100)}%`,
                    '--i': h,
                  } as CSSProperties
                }
              />
              <span>{h % 6 === 0 ? String(h).padStart(2, '0') : ''}</span>
            </div>
          ))}
        </div>
        <ul className="tips-list">
          <li>
            <Lightbulb size={16} /> {t('Most of your use is around')}{' '}
            <b>{String(busiest).padStart(2, '0')}:00</b>.
          </li>
          <li>
            <Lightbulb size={16} /> <b>{Math.round(day24.peakShare * 100)}%</b>{' '}
            {t('falls in the 17–21 peak, when grid tariffs are highest.')}{' '}
            {day24.peakShare > 0.25
              ? t('Moving laundry, dishwasher or charging to the night helps most.')
              : t('Nice: you already avoid most of it.')}
          </li>
        </ul>
      </section>
    </div>
  )
}
