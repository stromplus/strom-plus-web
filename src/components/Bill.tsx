import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Receipt } from 'lucide-react'
import { partColors } from '../lib/pricing.ts'
import type { Part } from '../lib/pricing.ts'
import { kr } from './Prices.tsx'
import { tx } from '../lib/i18n.ts'

export type Block = Part['key'] | 'subs'
type Rates = { power: number; grid: number; system: number; tax: number }
type Layout = 'combined' | 'split'
type Line = {
  blocks: Block[]
  name: string
  qty?: string
  amount: number
  also?: string
  what: [string, string]
}

export const blockColor = (b: Block) => (b === 'subs' ? 'var(--muted)' : partColors[b])
export const blockName = (b: Block) =>
  ({
    spot: tx('Spot', 'Spotpris'),
    markup: tx('Add-on', 'Tillæg'),
    grid: tx('Grid tariff', 'Nettarif'),
    system: 'Energinet',
    tax: tx('Tax', 'Elafgift'),
    vat: tx('VAT', 'Moms'),
    subs: tx('Subscriptions', 'Abonnementer'),
  })[b]

const dkk = (n: number) =>
  n.toLocaleString('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rate = (n: number) =>
  n.toLocaleString('da-DK', { minimumFractionDigits: 4, maximumFractionDigits: 4 })

// One quarter for a flat. Rounded from a real 2026 spot-contract bill; amounts before VAT.
export const KWH = 400
const EXAMPLE: Rates = { power: 1.48, grid: 0.375, system: 0.115, tax: 0.008 }
const SUPPLIER_SUB = 48
const GRID_SUB = 192

const taxText: [string, string] = [
  'Electricity tax per kWh, set by Parliament. Cut to 0.8 øre (1 øre with VAT) for 2026–27. On a 2022 bill it was about 0.95 kr per kWh with VAT, so this line used to be one of the biggest.',
  'Elafgift pr. kWh, fastsat af Folketinget. Sat ned til 0,8 øre (1 øre med moms) i 2026–27. På en regning fra 2022 var den omkring 0,95 kr pr. kWh med moms, så linjen var engang en af de største.',
]

// Like Strømlinet: few lines, prices before VAT, then a VAT line.
function combinedLines(r: Rates): Line[] {
  const base: Line[] = [
    {
      blocks: ['spot', 'markup'],
      name: 'Flex El',
      qty: `${KWH} kWh à ${rate(r.power)} kr`,
      amount: KWH * r.power,
      also: 'Elforbrug · Spotpris + tillæg · Variabel el',
      what: [
        'The electricity itself. Each quarter-hour’s spot price times what you used then, plus your supplier’s add-on, merged into one average price. This is where your choice of supplier matters.',
        'Selve strømmen. Hvert kvarters spotpris gange dit forbrug i det kvarter plus elselskabets tillæg, samlet i én gennemsnitspris. Her betyder dit valg af elselskab noget.',
      ],
    },
    {
      blocks: ['subs'],
      name: 'Transport fast',
      qty: '3 måneder',
      amount: SUPPLIER_SUB + GRID_SUB,
      also: 'Netabonnement · Abonnement',
      what: [
        'Fixed fees for the quarter, whatever you use: your grid company’s subscription and, with some suppliers, their own monthly fee. StrømPlus shows the grid part from Eloverblik; anything above it is your supplier’s.',
        'Faste gebyrer for kvartalet, uanset forbrug: netselskabets abonnement og hos nogle elselskaber også deres eget månedlige gebyr. StrømPlus viser netdelen fra Eloverblik; resten er elselskabets.',
      ],
    },
    {
      blocks: ['grid', 'system'],
      name: 'Transport tarif',
      qty: `${KWH} kWh à ${rate(r.grid + r.system)} kr`,
      amount: KWH * (r.grid + r.system),
      also: 'Nettarif + Systemydelser · Net- og systemtarif',
      what: [
        'Moving the power to your home: your grid company’s tariff (cheap at night, highest 17–21) plus Energinet’s national tariffs, merged into one average. You can’t switch these; you can only move use to cheaper hours.',
        'Transport af strømmen til dit hjem: netselskabets tarif (billig om natten, dyrest kl. 17–21) plus Energinets nationale tariffer, samlet i ét gennemsnit. Du kan ikke skifte dem væk, kun flytte forbrug til billigere timer.',
      ],
    },
    {
      blocks: ['tax'],
      name: 'Elafgift',
      qty: `${KWH} kWh à ${rate(r.tax)} kr`,
      amount: KWH * r.tax,
      what: taxText,
    },
  ]
  const net = base.reduce((sum, l) => sum + l.amount, 0)
  return [
    ...base,
    {
      blocks: ['vat'],
      name: `Moms (25 % af ${dkk(net)} kr)`,
      amount: net * 0.25,
      what: [
        '25% VAT on all of the above, including transport and tax.',
        '25 % moms af alt ovenfor, også af transport og afgift.',
      ],
    },
  ]
}

// Like Andel Energi: every party on its own line, prices incl. VAT, VAT shown at the bottom.
function splitLines(r: Rates): Line[] {
  return [
    {
      blocks: ['subs', 'vat'],
      name: 'Basis El',
      qty: '3 måneder',
      amount: SUPPLIER_SUB * 1.25,
      also: tx('Abonnement · named after your product', 'Abonnement · opkaldt efter dit produkt'),
      what: [
        'Your supplier’s subscription. Andel Energi names it after the product you have, like “Basis El”. Compare it when you switch supplier.',
        'Elselskabets abonnement. Andel Energi kalder det efter dit produkt, fx “Basis El”. Sammenlign det, når du skifter elselskab.',
      ],
    },
    {
      blocks: ['spot', 'markup', 'vat'],
      name: 'Elforbrug',
      qty: `${KWH} kWh à ${rate(r.power * 1.25)} kr`,
      amount: KWH * r.power * 1.25,
      also: 'Flex El · Spotpris + tillæg',
      what: [
        'The electricity itself: the spot price of every hour you used plus your supplier’s add-on, as one average with VAT.',
        'Selve strømmen: spotprisen for hver time, du brugte strøm, plus elselskabets tillæg, som ét gennemsnit med moms.',
      ],
    },
    {
      blocks: ['tax', 'vat'],
      name: 'Elafgift',
      qty: `${KWH} kWh à ${rate(r.tax * 1.25)} kr`,
      amount: KWH * r.tax * 1.25,
      what: taxText,
    },
    {
      blocks: ['subs', 'vat'],
      name: 'Netabonnement',
      qty: '3 måneder',
      amount: GRID_SUB * 1.25,
      also: 'Transport fast',
      what: [
        'Your grid company’s fixed fee for the connection and meter. StrømPlus reads it from Eloverblik when you connect.',
        'Netselskabets faste gebyr for tilslutning og måler. StrømPlus henter det fra Eloverblik, når du forbinder.',
      ],
    },
    {
      blocks: ['grid', 'vat'],
      name: 'Nettarif C',
      qty: `${KWH} kWh à ${rate(r.grid * 1.25)} kr`,
      amount: KWH * r.grid * 1.25,
      also: tx('Transport tarif (with Systemydelser)', 'Transport tarif (sammen med Systemydelser)'),
      what: [
        'Your grid company’s price per kWh. “C” is the ordinary household tariff. It depends on the hour: cheapest at night, highest 17–21.',
        'Netselskabets pris pr. kWh. “C” er den almindelige husstandstarif. Den afhænger af timen: billigst om natten, dyrest kl. 17–21.',
      ],
    },
    {
      blocks: ['system', 'vat'],
      name: 'Systemydelser',
      qty: `${KWH} kWh à ${rate(r.system * 1.25)} kr`,
      amount: KWH * r.system * 1.25,
      also: 'Energinet nettarif + systemtarif',
      what: [
        'Energinet’s national tariffs for the high-voltage grid and keeping the system balanced. The same for everyone in Denmark.',
        'Energinets nationale tariffer for højspændingsnettet og for at holde systemet i balance. De samme for alle i Danmark.',
      ],
    },
  ]
}

function summaryLines(used: number, paid: number, next: number): Line[] {
  return [
    {
      blocks: [],
      name: 'Dit elforbrug 01.09 – 30.11',
      amount: used,
      what: [
        'What you actually used last quarter, all included. Page 2 shows how it is calculated.',
        'Det, du faktisk brugte sidste kvartal, alt inklusive. Side 2 viser, hvordan det er beregnet.',
      ],
    },
    {
      blocks: [],
      name: 'Allerede indbetalt aconto',
      amount: -paid,
      also: 'Acontobetaling · Forudbetalt',
      what: [
        'What you already paid in advance for that quarter. If it was more than you used, the difference comes off this bill; if less, you pay the rest.',
        'Det, du allerede har betalt forud for kvartalet. Var det mere end dit forbrug, trækkes forskellen fra denne regning; var det mindre, betaler du resten.',
      ],
    },
    {
      blocks: [],
      name: 'El opkrævning 01.12 – 28.02',
      amount: next,
      also: 'Aconto · Forventet forbrug · Regning for perioden',
      what: [
        'A prepayment (aconto) for the next quarter, estimated from your usage and expected prices. Winter estimates are higher. Some suppliers, like Andel Energi, bill the coming quarter in advance in the same way.',
        'En forudbetaling (aconto) for næste kvartal, anslået ud fra dit forbrug og forventede priser. Vinterens skøn er højere. Nogle elselskaber, fx Andel Energi, opkræver det kommende kvartal forud på samme måde.',
      ],
    },
    {
      blocks: [],
      name: 'Andre betalinger',
      amount: 8,
      also: 'Gebyr',
      what: [
        'Small extra fees, for example for paying by Betalingsservice or by giro slip. Automatic payment is often cheaper.',
        'Små ekstra gebyrer, fx for betaling via Betalingsservice eller girokort. Automatisk betaling er ofte billigere.',
      ],
    },
  ]
}

const sum = (lines: Line[]) => lines.reduce((t, l) => t + l.amount, 0)
const round50 = (n: number) => Math.round(n / 50) * 50

export function BlockChips({ blocks }: { blocks: Block[] }) {
  return (
    <span className="block-chips">
      {blocks.map((b, i) => (
        <span key={b}>
          {i > 0 && '+'}
          <i style={{ '--c': blockColor(b) } as CSSProperties}>{blockName(b)}</i>
        </span>
      ))}
    </span>
  )
}

export function BillGuide({
  hl,
  setHl,
}: {
  hl: Block[] | undefined
  setHl: (b: Block[] | undefined) => void
}) {
  const [side, setSide] = useState<1 | 2>(2)
  const [layout, setLayout] = useState<Layout>('combined')
  const [active, setActive] = useState<number>()
  const r = EXAMPLE
  const usage = layout === 'combined' ? combinedLines(r) : splitLines(r)
  const used = sum(usage)
  const paid = round50(used * 1.04)
  const next = round50(used * 1.25)
  const summary = summaryLines(used, paid, next)
  const due = sum(summary)
  const lines = side === 1 ? summary : usage
  const exVat = used / 1.25
  const hover = (i: number) => ({
    onMouseEnter: () => {
      setActive(i)
      setHl(lines[i]!.blocks.filter((b) => b !== 'vat' || lines[i]!.blocks.length === 1))
    },
    onMouseLeave: () => {
      setActive(undefined)
      setHl(undefined)
    },
    onFocus: () => setActive(i),
    onBlur: () => setActive(undefined),
  })
  const lit = (i: number) =>
    active === i || (!!hl?.length && lines[i]!.blocks.some((b) => hl.includes(b)))
  const cls = (i: number) => (active === undefined && !hl?.length ? '' : lit(i) ? 'on' : 'off')
  return (
    <section className="panel bill-guide" id="bill">
      <div className="bill-intro">
        <span className="eyebrow">
          <Receipt size={13} /> {tx('Your bill, decoded', 'Din regning, forklaret')}
        </span>
        <h2>{tx('How to read your electricity bill', 'Sådan læser du din elregning')}</h2>
        <p>
          {tx(
            'Your bill is the rows of the table above, multiplied by what you used in the quarter, plus fixed subscriptions. Suppliers lay it out in one of two ways: a few combined lines before VAT, or each part on its own line with VAT included. Pick the one that looks like yours and point at a line.',
            'Din regning er rækkerne i tabellen ovenfor ganget med dit forbrug i kvartalet plus faste abonnementer. Elselskaberne opstiller den på en af to måder: få samlede linjer før moms, eller hver del på sin egen linje med moms. Vælg den, der ligner din, og peg på en linje.',
          )}
        </p>
      </div>

      <div className="bill-layout">
        <div className="bill-col">
          <div className="bill-switches">
            <div className="segment" role="tablist">
              {([1, 2] as const).map((s) => (
                <button
                  key={s}
                  role="tab"
                  aria-selected={side === s}
                  aria-pressed={side === s}
                  onClick={() => {
                    setSide(s)
                    setActive(undefined)
                  }}
                >
                  {s === 1
                    ? tx('Page 1 · Summary', 'Side 1 · Oversigt')
                    : tx('Page 2 · Calculation', 'Side 2 · Beregning')}
                </button>
              ))}
            </div>
            {side === 2 && (
              <div className="segment small" aria-label={tx('Bill layout', 'Regningens opstilling')}>
                {(['combined', 'split'] as const).map((l) => (
                  <button
                    key={l}
                    aria-pressed={layout === l}
                    onClick={() => {
                      setLayout(l)
                      setActive(undefined)
                    }}
                  >
                    {l === 'combined'
                      ? tx('Combined lines', 'Samlede linjer')
                      : tx('Separate lines', 'Separate linjer')}
                    <small>{l === 'combined' ? 'fx Strømlinet' : 'fx Andel Energi'}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="bill-paper" aria-label={tx('Example bill', 'Eksempel på elregning')}>
            <div className="bill-head">
              <div className="bill-brand">
                <span className="bill-logo">E</span>
                <div>
                  <b>Eksempel Energi</b>
                  <small>Faktura · 09.12.2026</small>
                </div>
              </div>
              <div className="bill-meta">
                <small>Side {side} af 2</small>
                <small>Målepunkts-ID 5713…</small>
              </div>
            </div>
            <div className="bill-section">
              <h4>
                {side === 1 ? 'Faktisk forbrug og aconto' : 'Dit elforbrug 01.09.2026 – 30.11.2026'}
              </h4>
              {lines.map((l, i) => (
                <div
                  key={l.name}
                  className={`bill-line ${cls(i)}`}
                  style={{ '--c': blockColor(l.blocks[0] ?? 'spot') } as CSSProperties}
                  tabIndex={0}
                  {...hover(i)}
                >
                  <span className="pin">{i + 1}</span>
                  <span className="bill-name">
                    {l.name}
                    {l.qty && <small>{l.qty}</small>}
                  </span>
                  <span className="bill-amount">{dkk(l.amount)}</span>
                </div>
              ))}
            </div>
            <div className="bill-total">
              <span>
                {side === 1
                  ? 'I alt til betaling'
                  : layout === 'split'
                    ? 'Regning for perioden'
                    : 'I alt inkl. moms'}
              </span>
              <b>{dkk(side === 1 ? due : used)} kr</b>
            </div>
            {side === 2 && (
              <small className="bill-avg">
                {layout === 'split'
                  ? `Heraf moms ${dkk(used - exVat)} kr`
                  : `Gennemsnitspris inkl. abonnement ${dkk((used / KWH) * 100)} øre/kWh inkl. moms`}
              </small>
            )}
            <small className="bill-foot">
              {tx(
                'Made-up company, rounded example numbers. Real bills use these lines or the other names shown on the right.',
                'Opdigtet selskab, afrundede eksempeltal. Rigtige regninger bruger disse linjer eller de andre navne, der står til højre.',
              )}
            </small>
          </div>
        </div>

        <ol className="bill-notes">
          {lines.map((l, i) => (
            <li
              key={l.name}
              className={cls(i)}
              style={{ '--c': blockColor(l.blocks[0] ?? 'spot') } as CSSProperties}
              {...hover(i)}
            >
              <span className="pin">{i + 1}</span>
              <div>
                <b>{l.name.replace(/ \(.*/, '')}</b>
                {l.blocks.length > 0 && <BlockChips blocks={l.blocks} />}
                {l.also && (
                  <span className="bill-also">
                    {tx('Also called:', 'Kaldes også:')} {l.also}
                  </span>
                )}
                <p>{tx(...l.what)}</p>
              </div>
            </li>
          ))}
          {side === 1 && (
            <li className="bill-sum">
              <p>
                {tx(
                  `Here: ${dkk(used)} used − ${dkk(paid)} already paid = ${dkk(used - paid)} kr, plus the next prepayment and fees = ${dkk(due)} kr to pay.`,
                  `Her: ${dkk(used)} brugt − ${dkk(paid)} allerede betalt = ${dkk(used - paid)} kr, plus næste forudbetaling og gebyrer = ${dkk(due)} kr at betale.`,
                )}
              </p>
            </li>
          )}
        </ol>
      </div>
    </section>
  )
}

const onBill: Record<Part['key'], string> = {
  spot: 'Flex El / Elforbrug',
  markup: 'Flex El / Elforbrug',
  grid: 'Transport tarif / Nettarif',
  system: 'Transport tarif / Systemydelser',
  tax: 'Elafgift',
  vat: 'Moms',
}

// The price of one kWh right now, one row per block, with the bill line each block ends up on.
export function KwhTable({
  parts,
  price,
  title,
  hl,
  setHl,
}: {
  parts: { key: Part['key']; amount: number }[]
  price: number
  title: string
  hl: Block[] | undefined
  setHl: (b: Block[] | undefined) => void
}) {
  const rows = parts.filter((p) => Math.abs(p.amount) > 0.0005)
  return (
    <div className="kwh-table">
      <div className="between">
        <span className="breakdown-title">{title}</span>
        <b className="breakdown-total">
          {kr(price)} <small>kr/kWh</small>
        </b>
      </div>
      <table>
        <thead>
          <tr>
            <th>{tx('Part', 'Del')}</th>
            <th>kr</th>
            <th>%</th>
            <th>{tx('On your bill', 'På din regning')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr
              key={p.key}
              className={hl?.length ? (hl.includes(p.key) ? 'on' : 'off') : ''}
              onMouseEnter={() => setHl([p.key])}
              onMouseLeave={() => setHl(undefined)}
            >
              <td>
                <i style={{ background: blockColor(p.key) }} />
                {blockName(p.key)}
              </td>
              <td>{kr(p.amount)}</td>
              <td>{p.amount / price < 0.01 ? '<1' : Math.round((p.amount / price) * 100)}</td>
              <td>{onBill[p.key]}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>{tx('Total', 'I alt')}</td>
            <td colSpan={3}>{kr(price)} kr/kWh</td>
          </tr>
        </tfoot>
      </table>
      <small>
        {tx(
          'Spot, grid tariff, Energinet and tax are before VAT; the add-on includes VAT.',
          'Spot, nettarif, Energinet og afgift er før moms; tillægget er inkl. moms.',
        )}
      </small>
    </div>
  )
}
