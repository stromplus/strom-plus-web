import { useState } from 'react'
import type { CSSProperties } from 'react'
import {
  ArrowRight,
  Building2,
  Factory,
  Flame,
  House,
  Landmark,
  Moon,
  Receipt,
  Sun,
  UtilityPole,
  BookOpen,
  Scale,
  Sparkles,
  Car,
} from 'lucide-react'
import { clock, day, localHour, slotAt } from '../lib/model.ts'
import type { Area, Market } from '../lib/model.ts'
import { partColors, parts, priceSlot } from '../lib/pricing.ts'
import type { Grid, PricedSlot, Pricing } from '../lib/pricing.ts'
import { kr } from './Prices.tsx'
import { num, t, tx } from '../lib/i18n.ts'
import { BillGuide, BlockChips, KwhTable } from './Bill.tsx'
import type { Block } from './Bill.tsx'

// Rough outlines (lon, lat) for a schematic map, projected to an equal-ish scale.
const shapes = {
  jutland: [
    [10.6, 57.74],
    [10.54, 57.44],
    [10.35, 57.1],
    [10.3, 56.95],
    [10.25, 56.7],
    [10.85, 56.52],
    [10.95, 56.25],
    [10.5, 56.1],
    [10.22, 56.15],
    [10.0, 55.71],
    [9.75, 55.57],
    [9.5, 55.5],
    [9.6, 55.25],
    [9.45, 55.05],
    [9.8, 54.9],
    [9.6, 54.83],
    [8.65, 54.9],
    [8.6, 55.3],
    [8.3, 55.45],
    [8.08, 55.56],
    [8.13, 56.0],
    [8.2, 56.7],
    [8.6, 57.12],
    [9.4, 57.18],
    [9.96, 57.59],
  ],
  funen: [
    [9.75, 55.5],
    [10.0, 55.6],
    [10.5, 55.55],
    [10.85, 55.3],
    [10.75, 55.05],
    [10.5, 55.03],
    [10.2, 55.08],
    [9.85, 55.2],
  ],
  zealand: [
    [11.08, 55.68],
    [11.4, 55.97],
    [11.85, 55.97],
    [12.3, 56.12],
    [12.62, 56.04],
    [12.6, 55.68],
    [12.2, 55.45],
    [12.45, 55.3],
    [12.05, 55.12],
    [11.9, 55.0],
    [11.3, 55.25],
    [11.13, 55.33],
  ],
  lolland: [
    [11.1, 54.85],
    [11.5, 54.83],
    [11.9, 54.95],
    [12.1, 54.75],
    [11.95, 54.57],
    [11.4, 54.65],
    [11.0, 54.75],
  ],
}
const project = ([lon, lat]: number[]) =>
  `${((lon! - 7.7) * 63).toFixed(1)},${((57.95 - lat!) * 111).toFixed(1)}`
const poly = (points: number[][]) => points.map(project).join(' ')

function DenmarkMap({ area, averages }: { area: Area; averages: Record<Area, number | undefined> }) {
  return (
    <svg
      className="dk-map"
      viewBox="0 0 400 390"
      role="img"
      aria-label={tx('Map of Denmark’s two price areas', 'Kort over Danmarks to prisområder')}
    >
      <defs>
        <pattern id="sea" width="10" height="10" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.9" fill="var(--line)" />
        </pattern>
      </defs>
      <rect width="400" height="390" rx="22" fill="url(#sea)" />
      <g className={`dk1${area === 'DK1' ? ' on' : ''}`}>
        <polygon points={poly(shapes.jutland)} />
        <polygon points={poly(shapes.funen)} />
      </g>
      <g className={`dk2${area === 'DK2' ? ' on' : ''}`}>
        <polygon points={poly(shapes.zealand)} />
        <polygon points={poly(shapes.lolland)} />
        <rect x="338" y="300" width="46" height="34" rx="8" className="inset" />
        <ellipse cx="361" cy="317" rx="13" ry="9" />
        <text x="361" y="348" className="small">
          Bornholm
        </text>
      </g>
      <line x1="206" y1="245" x2="203" y2="318" className="belt" />
      <text x="205" y="335" className="small">
        {tx('Great Belt link', 'Storebæltsforbindelsen')}
      </text>
      <g className="flag">
        <text x="70" y="140" className="area-name">
          DK1
        </text>
        <text x="70" y="160" className="small">
          {tx('West', 'Vest')} · {averages.DK1 === undefined ? '—' : `${kr(averages.DK1)} kr`}
        </text>
        <text x="345" y="200" className="area-name">
          DK2
        </text>
        <text x="345" y="220" className="small">
          {tx('East', 'Øst')} · {averages.DK2 === undefined ? '—' : `${kr(averages.DK2)} kr`}
        </text>
      </g>
      <g className="neighbours">
        <text x="40" y="24">
          ↑ {tx('Norway', 'Norge')}
        </text>
        <text x="322" y="40">
          {tx('Sweden', 'Sverige')} →
        </text>
        <text x="110" y="380">
          ↓ {tx('Germany', 'Tyskland')}
        </text>
        <text x="270" y="380">
          ↓ {tx('Germany', 'Tyskland')}
        </text>
      </g>
    </svg>
  )
}

function Lines({ series }: { series: Record<Area, number[]> }) {
  const all = [...series.DK1, ...series.DK2].filter(Number.isFinite)
  if (!all.length) return null
  const high = Math.max(...all),
    low = Math.min(0, ...all)
  const path = (values: number[]) =>
    values
      .map(
        (v, i) => `${i ? 'L' : 'M'}${(i / 23) * 300 + 10},${110 - ((v - low) / (high - low || 1)) * 95}`,
      )
      .join(' ')
  return (
    <svg className="lines" viewBox="0 0 320 130" role="img" aria-label="DK1 / DK2">
      {[0, 6, 12, 18, 23].map((h) => (
        <text key={h} x={(h / 23) * 300 + 10} y="127">
          {String(h).padStart(2, '0')}
        </text>
      ))}
      <path d={path(series.DK1)} className="dk1-line" />
      <path d={path(series.DK2)} className="dk2-line" />
    </svg>
  )
}

const roles = () => [
  {
    icon: Receipt,
    who: tx('Electricity supplier', 'Elselskab'),
    da: 'Elhandelsselskab',
    examples: 'Andel Energi, Norlys, OK, EWII…',
    choose: tx('You choose it', 'Du vælger selv'),
    text: tx(
      'Buys power on the market at the spot price and sends your bill. Adds a markup (tillæg) and a monthly subscription. You can switch supplier at any time.',
      'Køber strøm på markedet til spotpris og sender din regning. Lægger et tillæg og et månedligt abonnement på. Du kan skifte elselskab når som helst.',
    ),
    key: 'markup' as const,
    bill: ['spot', 'markup', 'subs'] as Block[],
    lines: 'Flex El / Elforbrug · Abonnement',
  },
  {
    icon: UtilityPole,
    who: tx('Grid company', 'Netselskab'),
    da: 'Netselskab',
    examples: 'Radius, Cerius, N1, TREFOR, Konstant…',
    choose: tx('Set by your address', 'Bestemt af din adresse'),
    text: tx(
      'Owns the local cables and your meter. Charges a grid tariff that is cheapest at night and most expensive 17–21.',
      'Ejer de lokale kabler og din måler. Opkræver en nettarif, der er billigst om natten og dyrest kl. 17–21.',
    ),
    key: 'grid' as const,
    bill: ['grid', 'subs'] as Block[],
    lines: 'Transport tarif / Nettarif · Transport fast / Netabonnement',
  },
  {
    icon: Building2,
    who: 'Energinet',
    da: tx('National grid operator', 'Den nationale systemoperatør'),
    examples: tx('Owned by the Danish state', 'Ejet af den danske stat'),
    choose: tx('Same for everyone', 'Ens for alle'),
    text: tx(
      'Runs the high-voltage grid and keeps the system balanced. Adds transmission and system tariffs per kWh.',
      'Driver højspændingsnettet og holder systemet i balance. Opkræver net- og systemtarif pr. kWh.',
    ),
    key: 'system' as const,
    bill: ['system'] as Block[],
    lines: 'Transport tarif / Systemydelser',
  },
  {
    icon: Landmark,
    who: tx('The state', 'Staten'),
    da: 'Staten',
    examples: tx('Elafgift + VAT', 'Elafgift + moms'),
    choose: tx('Set by law', 'Fastsat ved lov'),
    text: tx(
      'Electricity tax per kWh (cut to 0.8 øre in 2026–27), then 25% VAT on the whole price.',
      'Elafgift pr. kWh (sat ned til 0,8 øre i 2026–27) og derefter 25 % moms af hele prisen.',
    ),
    key: 'tax' as const,
    bill: ['tax', 'vat'] as Block[],
    lines: 'Elafgift · Moms',
  },
]

const zones = [
  {
    from: 0,
    to: 6,
    icon: Moon,
    color: 'var(--green)',
    en: 'Night',
    da: 'Nat',
    hours: '00–06',
  },
  {
    from: 6,
    to: 17,
    icon: Sun,
    color: 'var(--gold)',
    en: 'Day',
    da: 'Dag',
    hours: '06–17',
  },
  {
    from: 17,
    to: 21,
    icon: Flame,
    color: 'var(--coral)',
    en: 'Peak',
    da: 'Spidslast',
    hours: '17–21',
  },
  {
    from: 21,
    to: 24,
    icon: Sun,
    color: 'var(--gold)',
    en: 'Evening',
    da: 'Aften',
    hours: '21–24',
  },
]

// Grid tariff over 24 hours as a stepped landscape with zone cards and a "now" marker.
function TariffDay({ rates, now, name }: { rates: number[]; now: number; name: string }) {
  if (rates.length !== 24 || !rates.some((r) => r > 0)) return null
  const high = Math.max(...rates)
  const W = 720,
    H = 190,
    top = 22
  const x = (h: number) => (h / 24) * W
  const y = (v: number) => H - 26 - (v / high) * (H - 26 - top)
  let d = `M0 ${H - 26}`
  rates.forEach((v, h) => (d += ` L${x(h)} ${y(v)} L${x(h + 1)} ${y(v)}`))
  d += ` L${W} ${H - 26} Z`
  const night = rates[2]!,
    peak = rates[18]!
  const nowX = x(localHour(now))
  const ev = 10 * 1.25
  return (
    <div className="tariff-day">
      <div className="zone-cards">
        {zones.slice(0, 3).map((z) => {
          const v = rates[z.from]!
          const times = night > 0 ? v / night : 1
          return (
            <div key={z.en} className="zone" style={{ '--c': z.color } as CSSProperties}>
              <z.icon />
              <span>
                {tx(z.en, z.da)} <small>{z.from === 6 ? '06–17 · 21–24' : z.hours}</small>
              </span>
              <b>
                {num(v)} <small>kr/kWh</small>
              </b>
              <em>
                {z.from === 0
                  ? tx('Base rate', 'Basispris')
                  : `×${num(times, 1)} ${tx('the night rate', 'nattens pris')}`}
              </em>
            </div>
          )
        })}
      </div>
      <small className="tariff-note">
        {tx('Grid tariff per kWh, before VAT, today.', 'Nettarif pr. kWh, før moms, i dag.')}
      </small>
      <svg viewBox={`0 0 ${W} ${H}`} className="tariff-land" role="img" aria-label={name}>
        <defs>
          <linearGradient id="land" x1="0" x2="1">
            {zones.flatMap((z) => [
              <stop key={z.en + 'a'} offset={z.from / 24} stopColor={z.color} />,
              <stop key={z.en + 'b'} offset={z.to / 24} stopColor={z.color} />,
            ])}
          </linearGradient>
          <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="white" stopOpacity=".9" />
            <stop offset="1" stopColor="white" stopOpacity=".15" />
          </linearGradient>
          <mask id="land-mask">
            <rect width={W} height={H} fill="url(#fade)" />
          </mask>
        </defs>
        {zones.map((z) => (
          <rect
            key={z.en}
            x={x(z.from)}
            y="0"
            width={x(z.to) - x(z.from)}
            height={H - 26}
            className="zone-bg"
            style={{ fill: z.color }}
          />
        ))}
        <path d={d} fill="url(#land)" mask="url(#land-mask)" className="land" />
        <path
          d={d.replace(/ Z$/, '')}
          fill="none"
          stroke="var(--ink)"
          strokeOpacity=".25"
          strokeWidth="1.5"
        />
        {rates.map((v, h) =>
          h === 2 || h === 10 || h === 18 ? (
            <text key={h} x={x(h + 0.5)} y={y(v) - 8} className="land-value">
              {num(v)} kr
            </text>
          ) : null,
        )}
        <line x1={nowX} x2={nowX} y1="8" y2={H - 26} className="now-line" />
        <text x={Math.min(W - 24, Math.max(24, nowX))} y="14" className="now-label">
          {t('Now')}
        </text>
        {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
          <text key={h} x={Math.min(W - 10, Math.max(10, x(h)))} y={H - 6} className="land-hour">
            {String(h % 24).padStart(2, '0')}
          </text>
        ))}
      </svg>
      <div className="tariff-callout">
        <Car size={20} />
        <p>
          {tx('Charging 10 kWh at 18:00 costs', 'At lade 10 kWh kl. 18 koster')}{' '}
          <b>{num(peak * ev)} kr</b>{' '}
          {tx('in grid tariff alone, at 02:00 only', 'alene i nettarif, kl. 02 kun')}{' '}
          <b>{num(night * ev)} kr</b> ({tx('incl. VAT', 'inkl. moms')}).{' '}
          {tx(
            'Rates are higher in winter (October–March) than in summer.',
            'Satserne er højere om vinteren (oktober–marts) end om sommeren.',
          )}
        </p>
      </div>
    </div>
  )
}

// Donut of the price parts with the total in the middle.
function Donut({ slot }: { slot: PricedSlot }) {
  const items = parts(slot).filter((p) => p.amount > 0)
  const sum = items.reduce((a, p) => a + p.amount, 0) || 1
  let offset = 0
  return (
    <svg viewBox="0 0 120 120" className="donut" aria-hidden="true">
      <circle cx="60" cy="60" r="46" className="donut-track" />
      {items.map((p) => {
        const len = (p.amount / sum) * 289
        const el = (
          <circle
            key={p.key}
            cx="60"
            cy="60"
            r="46"
            stroke={partColors[p.key]}
            strokeDasharray={`${Math.max(0, len - 2)} ${289}`}
            strokeDashoffset={-offset}
            className="donut-part"
          />
        )
        offset += len
        return el
      })}
      <text x="60" y="58" className="donut-total">
        {num(slot.price)}
      </text>
      <text x="60" y="74" className="donut-unit">
        kr/kWh
      </text>
    </svg>
  )
}

export function Explainer({
  market,
  grids,
  area,
  now,
  gridId,
  setGridId,
}: {
  market: Market | undefined
  grids: Grid[] | undefined
  area: Area
  now: number
  gridId: string
  setGridId: (id: string) => void
}) {
  const [markup, setMarkup] = useState(5)
  const [hl, setHl] = useState<Block[]>()
  const fallback = grids?.find((g) => (area === 'DK2' ? /radius/i : /n1/i).test(g.name)) ?? grids?.[0]
  const grid = grids?.find((g) => g.id === gridId) ?? fallback
  const pricing: Pricing | undefined = grid && {
    mode: 'estimate',
    profile: { area, gridId: grid.id, supplier: '', tariff: 0, markup },
    grid,
  }
  const today = (market?.[area] ?? []).filter((s) => day(s.time) === day(now))
  const priced = pricing
    ? today.flatMap((s) => {
        const p = priceSlot(s, pricing)
        return p ? [p] : []
      })
    : []
  const current = priced.find((s) => s.time === slotAt(now)) ?? priced[0]
  const hours: (PricedSlot | undefined)[] = Array.from({ length: 24 }, (_, h) =>
    priced.find((s) => localHour(s.time) === h),
  )
  const gridRate = (s?: PricedSlot) => (s ? (parts(s).find((p) => p.key === 'grid')?.amount ?? 0) : 0)
  const spotHours = (a: Area) =>
    Array.from({ length: 24 }, (_, h) => {
      const g = (market?.[a] ?? []).filter(
        (s) => day(s.time) === day(now) && Math.floor(localHour(s.time)) === h,
      )
      return g.length ? g.reduce((t, s) => t + s.price, 0) / g.length / 1000 : NaN
    })
  const series = { DK1: spotHours('DK1'), DK2: spotHours('DK2') }
  const avg = (v: number[]) => {
    const f = v.filter(Number.isFinite)
    return f.length ? f.reduce((a, b) => a + b, 0) / f.length : undefined
  }
  const averages = { DK1: avg(series.DK1), DK2: avg(series.DK2) }
  const share = current ? parts(current) : []
  const C = (k: keyof typeof partColors) => ({ '--c': partColors[k] }) as CSSProperties
  return (
    <div className="page explainer">
      <div className="page-head">
        <div>
          <span className="eyebrow">
            <BookOpen size={13} /> {t('Guide')}
          </span>
          <h1>{t('How electricity prices work in Denmark')}</h1>
          <p>{t('Where every krone of your kWh goes, who sets it, and why the time of day matters.')}</p>
        </div>
      </div>

      <section className="panel" id="journey">
        <h2>
          <ArrowRight /> {tx('From wind turbine to your socket', 'Fra vindmølle til stikkontakt')}
        </h2>
        <div className="flow">
          <figure>
            <img
              src="/img/production.jpg"
              alt={tx('Offshore wind turbines at sunset', 'Havvindmøller i solnedgang')}
              loading="lazy"
            />
            <figcaption>
              <div className="fig-head">
                <Factory size={18} />
                <b>{tx('1 · Production & market', '1 · Produktion og marked')}</b>
              </div>
              <p>
                {tx(
                  'Wind, solar and power plants sell into Nord Pool. Supply and demand set a new spot price for every 15 minutes, published the day before around 13:00.',
                  'Vind, sol og kraftværker sælger strøm via Nord Pool. Udbud og efterspørgsel fastsætter en ny spotpris for hvert kvarter, offentliggjort dagen før omkring kl. 13.',
                )}
              </p>
              <div className="chips">
                <span className="chip" style={C('spot')}>
                  {t('Spot price')}
                </span>
              </div>
            </figcaption>
          </figure>
          <i className="current" aria-hidden="true" />
          <figure>
            <img
              src="/img/grid.jpg"
              alt={tx(
                'High-voltage pylons across Danish farmland',
                'Højspændingsmaster over dansk landbrugsjord',
              )}
              loading="lazy"
            />
            <figcaption>
              <div className="fig-head">
                <UtilityPole size={18} />
                <b>{tx('2 · Transport', '2 · Transport')}</b>
              </div>
              <p>
                {tx(
                  'Energinet carries it across the country at high voltage. Your local grid company brings it down the street and measures it in your meter.',
                  'Energinet fører strømmen gennem landet ved høj spænding. Dit lokale netselskab bringer den ned ad vejen og måler den i din elmåler.',
                )}
              </p>
              <div className="chips">
                <span className="chip" style={C('system')}>
                  {tx('Energinet tariffs', 'Energinets tariffer')}
                </span>
                <span className="chip" style={C('grid')}>
                  {tx('Grid tariff', 'Nettarif')}
                </span>
              </div>
            </figcaption>
          </figure>
          <i className="current" aria-hidden="true" />
          <figure>
            <img
              src="/img/home.jpg"
              alt={tx('Danish house at dusk with an electric car', 'Dansk hus i skumringen med elbil')}
              loading="lazy"
            />
            <figcaption>
              <div className="fig-head">
                <House size={18} />
                <b>{tx('3 · Your home & bill', '3 · Dit hjem og din regning')}</b>
              </div>
              <p>
                {tx(
                  'Your supplier collects everything on one bill and adds its markup. The state adds electricity tax, and then 25% VAT on the whole amount.',
                  'Dit elselskab samler det hele på én regning og lægger sit tillæg på. Staten lægger elafgift på og derefter 25 % moms af det hele.',
                )}
              </p>
              <div className="chips">
                <span className="chip" style={C('tax')}>
                  {tx('Tax', 'Afgift')}
                </span>
                <span className="chip" style={C('vat')}>
                  {tx('VAT', 'Moms')}
                </span>
                <span className="chip" style={C('markup')}>
                  {tx('Markup', 'Tillæg')}
                </span>
              </div>
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="panel split" id="spot">
        <div>
          <h2>
            <Scale /> {tx('East vs West: DK1 and DK2', 'Øst og vest: DK1 og DK2')}
          </h2>
          <p>
            {tx(
              'Denmark is split into two price areas at the Great Belt. DK1 (Jutland and Funen) is coupled to Norway, Germany and the Netherlands. DK2 (Zealand, Lolland-Falster and Bornholm) is coupled to Sweden and Germany.',
              'Danmark er delt i to prisområder ved Storebælt. DK1 (Jylland og Fyn) er koblet til Norge, Tyskland og Holland. DK2 (Sjælland, Lolland-Falster og Bornholm) er koblet til Sverige og Tyskland.',
            )}
          </p>
          <p>
            {tx(
              'When the cable across the Great Belt has spare capacity, both areas usually get the same price. When it is full, prices split. Windy days often make the west cheaper. Your area follows your address, not your supplier.',
              'Når kablet over Storebælt har ledig kapacitet, får begge områder som regel samme pris. Når det er fuldt, deler priserne sig. Blæsende dage gør ofte vest billigere. Dit område følger din adresse, ikke dit elselskab.',
            )}
          </p>
          <Lines series={series} />
          <div className="legend lines-legend">
            <span className="l1">
              DK1 {tx('West', 'Vest')}{' '}
              {averages.DK1 !== undefined && `· ${t('avg')} ${kr(averages.DK1)} kr`}
            </span>
            <span className="l2">
              DK2 {tx('East', 'Øst')}{' '}
              {averages.DK2 !== undefined && `· ${t('avg')} ${kr(averages.DK2)} kr`}
            </span>
          </div>
          <small>
            {tx(
              'Today’s spot price per hour, excl. VAT and tariffs.',
              'Dagens spotpris pr. time, ekskl. moms og tariffer.',
            )}
          </small>
        </div>
        <DenmarkMap area={area} averages={averages} />
      </section>

      <section className="roles" id="who">
        {roles().map((r) => (
          <div key={r.who} className="panel role" style={C(r.key)}>
            <r.icon />
            <span className="eyebrow">{r.choose}</span>
            <h3>{r.who}</h3>
            <small>
              {r.da} · {r.examples}
            </small>
            <p>{r.text}</p>
            <div
              className={`on-bill ${hl?.length && !r.bill.some((b) => hl.includes(b)) ? 'off' : ''}`}
              onMouseEnter={() => setHl(r.bill)}
              onMouseLeave={() => setHl(undefined)}
            >
              <small>{tx('On your bill', 'På din regning')}</small>
              <b>{r.lines}</b>
              <BlockChips blocks={r.bill} />
            </div>
          </div>
        ))}
      </section>

      <section className="panel tariff-panel" id="tariff">
        <div className="between wrap">
          <div>
            <h2>
              <UtilityPole /> {tx('Why the time of day matters', 'Derfor betyder tidspunktet noget')}
            </h2>
            <p>
              {tx(
                'Your grid company charges a different amount per kWh across the day. Using power in the 17–21 peak costs several times the night rate, even when the spot price is the same.',
                'Dit netselskab tager forskellig betaling pr. kWh hen over døgnet. Strøm i spidslasten 17–21 koster flere gange nattens pris – også når spotprisen er den samme.',
              )}
            </p>
          </div>
          <select
            className="grid-pick"
            value={grid?.id ?? ''}
            onChange={(e) => setGridId(e.target.value)}
            disabled={!grids}
            aria-label={t('Grid company')}
          >
            {!grids && <option>{tx('Loading grid companies…', 'Henter netselskaber…')}</option>}
            {grids?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {g.id.split(':')[1]}
              </option>
            ))}
          </select>
        </div>
        <TariffDay rates={hours.map(gridRate)} now={now} name={grid?.name ?? ''} />
      </section>

      <section className="together" id="now">
        <div className="together-text">
          <span className="eyebrow">
            <Sparkles size={13} /> {tx('Putting it all together', 'Det hele samlet')}
          </span>
          <h2>{tx('So what does one kWh cost right now?', 'Hvad koster én kWh lige nu?')}</h2>
          <p>
            {tx(
              'Add the pieces from above: the market’s spot price, your grid company’s tariff for this hour, Energinet and electricity tax. Then 25% VAT, and finally your supplier’s markup.',
              'Læg delene ovenfor sammen: markedets spotpris, dit netselskabs tarif for denne time, Energinet og elafgift. Derefter 25 % moms og til sidst dit elselskabs tillæg.',
            )}
          </p>
          <div className="formula">
            <span style={C('spot')}>( {tx('Spot', 'Spot')}</span>+
            <span style={C('grid')}>{tx('Grid tariff', 'Nettarif')}</span>+
            <span style={C('system')}>Energinet</span>+
            <span style={C('tax')}>{tx('Tax', 'Afgift')} )</span>×
            <span style={C('vat')}>
              {num(1.25)} {tx('VAT', 'moms')}
            </span>
            +<span style={C('markup')}>{tx('Markup', 'Tillæg')}</span>
          </div>
          <div className="two">
            <label>
              {t('Grid company')}
              <select
                value={grid?.id ?? ''}
                onChange={(e) => setGridId(e.target.value)}
                disabled={!grids}
              >
                {!grids && <option>{tx('Loading grid companies…', 'Henter netselskaber…')}</option>}
                {grids?.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · {g.id.split(':')[1]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx('Supplier markup · øre incl. VAT', 'Tillæg · øre inkl. moms')}
              <input
                type="number"
                min="0"
                step="0.5"
                value={markup}
                onChange={(e) => setMarkup(Number(e.target.value) || 0)}
              />
            </label>
          </div>
          <small>
            {tx(
              'Example markup. Check your own supplier’s “tillæg”.',
              'Eksempel på tillæg. Tjek dit eget elselskabs tillæg.',
            )}
          </small>
        </div>
        <div className="price-card">
          {current ? (
            <>
              <Donut slot={current} />
              <KwhTable
                parts={share}
                price={current.price}
                title={`${t('Now')} · ${clock(now)} · ${area}`}
                hl={hl}
                setHl={setHl}
              />
            </>
          ) : (
            <p className="empty-note">
              {tx('Loading today’s prices and tariffs…', 'Henter dagens priser og tariffer…')}
            </p>
          )}
        </div>
      </section>

      <BillGuide hl={hl} setHl={setHl} />

      <small className="guide-sources">
        {t('Source:')}{' '}
        <a href="https://www.energidataservice.dk/" target="_blank" rel="noreferrer">
          Energi Data Service
        </a>
        ,{' '}
        <a href="https://energinet.dk/el/elmarkedet/tariffer/" target="_blank" rel="noreferrer">
          Energinet
        </a>
        ,{' '}
        <a
          href="https://skat.dk/erhverv/afgifter-paa-varer-og-ydelser-punktafgifter/nyhedsbrev-afgifter/midlertidig-nedsaettelse-af-elafgiften-i-2026-og-2027"
          target="_blank"
          rel="noreferrer"
        >
          Skattestyrelsen
        </a>
        . {tx('Photos are illustrative.', 'Billederne er illustrationer.')}
      </small>
    </div>
  )
}
