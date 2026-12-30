import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  alternatives,
  cheapest,
  clock,
  evNeed,
  flexibleRun,
  day,
  daylight,
  dialTimes,
  finishLimit,
  localHour,
  planRun,
  quarter,
  tomorrow,
} from '../src/lib/model.ts'
import { areaForPostcode, averageSlot, parts, priceSlot } from '../src/lib/pricing.ts'
import { readCharges, readFixed, readSeries } from '../src/lib/eloverblik.ts'
import { costHours, historyPricing, months, years } from '../src/lib/usage.ts'

test('clock rolls through midnight without reusing yesterday’s or unpublished quarters', () => {
  const time = Date.parse('2026-12-19T22:45Z')
  const ticks = dialTimes(
    [
      { time, price: 2 },
      { time: time + quarter, price: 1 },
    ],
    time + 12345,
  )
  assert.equal(ticks.length, 96)
  assert.equal(localHour(ticks[0]!.time), 23.75)
  assert.equal(clock(ticks[1]!.time), '00:00')
  assert.equal(ticks[1]!.slot?.price, 1)
  assert.equal(ticks[2]!.slot, undefined)
})

test('daylight uses Danish local time through winter and summer', () => {
  const city = { lat: 55.6761, lon: 12.5683 }
  const winter = daylight('2026-12-21', city)
  const summer = daylight('2026-06-21', city)
  assert.ok(Math.abs(localHour(winter.rise) - 8.62) < 0.13)
  assert.ok(Math.abs(localHour(winter.set) - 15.65) < 0.13)
  assert.ok(Math.abs(localHour(summer.rise) - 4.43) < 0.13)
  assert.ok(Math.abs(localHour(summer.set) - 21.97) < 0.13)
})

test('spot is independent of household charges and VAT is applied once', () => {
  const profile = { area: 'DK2' as const, gridId: '', supplier: '', tariff: 46, markup: 5 }
  const slot = { time: Date.parse('2026-12-19T15:00Z'), price: 800 }
  assert.equal(priceSlot(slot, { mode: 'estimate', profile })?.price, 1.625)
  assert.equal(priceSlot(slot, { mode: 'spot', vat: false })?.price, 0.8)
  assert.equal(priceSlot(slot, { mode: 'spot', vat: true })?.price, 1)
  assert.equal(priceSlot({ ...slot, price: -100 }, { mode: 'spot', vat: true })?.price, -0.125)
  assert.equal(areaForPostcode('3520'), 'DK2')
  assert.equal(areaForPostcode('8000'), 'DK1')
})

test('Danish grid schedule can change the planner recommendation and expires without a fallback', () => {
  const time = Date.parse('2026-12-19T16:00Z')
  const profile = { area: 'DK2' as const, gridId: 'g', tariff: 0, markup: 5, supplier: '' }
  const rates = Array.from({ length: 24 }, (_, i) => (i === 17 ? 0.955573 : 0.106175))
  const grid = {
    id: 'g',
    name: 'Example grid',
    tariffs: [{ name: 'C', rates, from: '2026-10-01', until: '2027-01-01' }],
  }
  const prices = Array.from({ length: 8 }, (_, i) => ({
    price: i < 4 ? 700 : 900,
    time: time + quarter * i,
  }))
  const estimate = prices.map((s) => priceSlot(s, { mode: 'estimate', profile, grid })!)
  assert.ok(Math.abs(estimate[0]!.price - ((0.7 + 0.955573 + 0.115 + 0.008) * 1.25 + 0.05)) < 1e-9)
  assert.equal(planRun(estimate, time, 4, Infinity, 1)?.start, time + 4 * quarter)
  assert.equal(
    priceSlot(
      { time: Date.parse('2026-12-31T23:00Z'), price: 700 },
      { mode: 'estimate', profile, grid },
    ),
    undefined,
  )
  assert.equal(priceSlot(prices[0]!, { mode: 'estimate', profile }), undefined)
})

test('meter tariffs replace grid and tax estimates and skip subscriptions and expired charges', () => {
  const tariffs = readCharges(
    [
      {
        success: true,
        result: {
          meteringPointId: 'example',
          tariffs: [
            {
              name: 'Grid',
              validFromDate: '2026-12-18T23:00:00Z',
              prices: Array.from({ length: 24 }, (_, i) => ({
                position: String(i + 1),
                price: i === 17 ? 0.4 : 0.1,
              })).reverse(),
            },
            { name: 'Expired', validToDate: '2026-12-19', prices: [{ position: '1', price: 3 }] },
            { name: 'Tax', prices: [{ position: '1', price: 0.008 }] },
          ],
          subscriptions: [{ price: 99 }],
        },
      },
    ],
    'example',
  )
  const slot = { time: Date.parse('2026-12-19T16:15Z'), price: 1000 }
  const price = priceSlot(slot, {
    mode: 'meter',
    meter: { tariffs, area: 'DK2', markup: 5, supplier: '' },
  })
  assert.deepEqual(
    price?.extras.map((t) => t.name),
    ['Grid', 'Tax'],
  )
  assert.ok(Math.abs(price!.price - 1.81) < 1e-9)
  assert.throws(() => readCharges([{ success: false }], 'example'))
  assert.throws(() =>
    readCharges([{ success: true, result: { meteringPointId: 'wrong', tariffs: [] } }], 'example'),
  )
})

test('choose only contiguous runs, including the last possible run before a deadline', () => {
  const slots = [0, 1, 3, 4, 5].map((n, i) => ({ time: quarter * n, price: [4, -3, -5, 1, -10][i]! }))
  assert.deepEqual(cheapest(slots, 2, 0, quarter * 5), { time: 3 * quarter, price: -2 })
  assert.equal(cheapest(slots, 3, quarter, quarter * 5), undefined)
  assert.equal(cheapest(slots, 2, 0)?.time, 4 * quarter)
})

test('Danish calendar days include both clock changes and duplicate wall hours', () => {
  for (const [date, count] of [
    ['2026-03-29', 92],
    ['2026-10-25', 100],
  ] as const) {
    const noon = Date.parse(`${date}T12:00Z`)
    const ticks = Array.from({ length: 192 }, (_, i) => noon + (i - 96) * quarter).filter(
      (t) => day(t) === date,
    )
    assert.equal(ticks.length, count)
    assert.equal(day(ticks.at(-1)! + quarter), tomorrow(noon))
    assert.equal(ticks.filter((t) => clock(t) === '02:00').length, count === 100 ? 2 : 0)
  }
})

test('planner compares the next full interval against an overnight run that fits the deadline', () => {
  const base = Date.parse('2026-12-19T22:00Z')
  const now = base + 60000
  const slots = [0, 4, 4, 1, 1, -2].map((price, i) => ({ time: base + i * quarter, price }))
  const limit = finishLimit(now, tomorrow(now), '00:20')!
  const run = planRun(slots, now, 2, limit, 1.5)
  assert.deepEqual(run, {
    start: base + 3 * quarter,
    end: base + 5 * quarter,
    rate: 1,
    cost: 1.5,
    comparison: { start: base + quarter, cost: 6, saving: 4.5 },
  })
  assert.equal(planRun(slots, now, 2, finishLimit(now, day(now), '23:40')!, 1.5), undefined)
})

test('planner omits a misleading comparison after a missing price and rejects zero energy', () => {
  const slots = [
    { price: 2, time: quarter },
    { price: 1, time: quarter * 2 },
  ]
  assert.equal(planRun(slots, 0, 2, Infinity, 1)?.comparison, undefined)
  assert.equal(planRun(slots, 0, 2, Infinity, 0), undefined)
})

test('planner handles missing and repeated Danish finish times', () => {
  const spring = Date.parse('2026-03-28T21:00Z')
  const autumn = Date.parse('2026-10-24T21:00Z')
  assert.equal(finishLimit(spring, tomorrow(spring), '02:30'), undefined)
  assert.equal(finishLimit(autumn, tomorrow(autumn), '02:30'), Date.parse('2026-10-25T00:30Z'))
  assert.equal(finishLimit(autumn, tomorrow(autumn), '07:00'), Date.parse('2026-10-25T06:00Z'))
})

const series = (prices: number[], start = Date.parse('2026-12-20T00:00Z')) =>
  prices.map((price, i) => ({ time: start + i * quarter, price }))

test('flexible charging picks the cheapest separate quarters and merges neighbours', () => {
  const slots = series([5, 1, 1, 6, 2, 9, 1])
  const run = flexibleRun(slots, slots[0]!.time, 4, Infinity, 4)!
  assert.deepEqual(
    run.windows.map((w) => (w.start - slots[0]!.time) / quarter),
    [1, 4, 6],
  )
  assert.equal(run.windows[0]!.end - run.windows[0]!.start, 2 * quarter)
  assert.equal(run.rate, 1.25)
  assert.equal(run.comparison?.cost, ((5 + 1 + 1 + 6) / 4) * 4)
  assert.equal(flexibleRun(slots, slots[0]!.time, 8, Infinity, 4), undefined)
  assert.equal(flexibleRun(slots, slots[0]!.time, 4, slots[3]!.time, 4), undefined)
})

test('alternative starts never overlap the recommendation or each other', () => {
  const slots = series([3, 1, 1, 3, 2, 2, 3, 4, 1.5, 1.5])
  const picks = alternatives(slots, slots[0]!.time, 2, Infinity, slots[1]!.time)
  const starts = picks.map((p) => (p.time - slots[0]!.time) / quarter)
  assert.deepEqual(starts, [4, 6, 8])
  assert.ok(picks.every((p) => p.time !== slots[1]!.time))
})

test('EV need includes charging loss and rounds up to whole quarters', () => {
  const need = evNeed({ battery: 75, from: 20, to: 80, charger: 7.4 })!
  assert.equal(need.kwh, 50)
  assert.equal(need.quarters, 28)
  assert.equal(evNeed({ battery: 60, from: 80, to: 80, charger: 11 }), undefined)
})

test('consumption series read hours and calendar months from Eloverblik documents', () => {
  const doc = (Period: unknown[]) => [
    { success: true, MyEnergyData_MarketDocument: { TimeSeries: [{ Period }] } },
  ]
  const hours = readSeries(
    doc([
      {
        resolution: 'PT1H',
        timeInterval: { start: '2026-12-18T23:00:00Z' },
        Point: [
          { position: '1', 'out_Quantity.quantity': '0.400' },
          { position: '2', 'out_Quantity.quantity': '0.250' },
          { position: 'x', 'out_Quantity.quantity': '9' },
        ],
      },
    ]),
  )
  assert.deepEqual(
    hours.map((h) => [clock(h.time), h.kwh]),
    [
      ['00:00', 0.4],
      ['01:00', 0.25],
    ],
  )
  const months = readSeries(
    doc([
      {
        resolution: 'P1M',
        timeInterval: { start: '2026-02-28T23:00:00Z' },
        Point: [{ position: '1', 'out_Quantity.quantity': '310' }],
      },
      {
        resolution: 'P1M',
        timeInterval: { start: '2026-03-31T22:00:00Z' },
        Point: [{ position: '1', 'out_Quantity.quantity': '280' }],
      },
    ]),
  )
  assert.deepEqual(
    months.map((m) => day(m.time).slice(0, 7)),
    ['2026-03', '2026-04'],
  )
  assert.throws(() => readSeries([{ success: false }]), /consumption/)
})

test('price parts group meter charges and average a full hour', () => {
  const tariffs = [
    { name: 'Nettarif C', from: '2026-01-01T00:00', until: null, rates: [0.3] },
    { name: 'Systemtarif', from: '2026-01-01T00:00', until: null, rates: [0.07] },
    { name: 'Transmissions nettarif', from: '2026-01-01T00:00', until: null, rates: [0.05] },
    { name: 'Elafgift', from: '2026-01-01T00:00', until: null, rates: [0.008] },
  ]
  const pricing = {
    mode: 'meter' as const,
    meter: { area: 'DK2' as const, supplier: '', markup: 4, tariffs },
  }
  const hour = series([800, 1000, 1200, 1000]).map((s) => priceSlot(s, pricing)!)
  const avg = averageSlot(hour)!
  const grouped = parts(avg)
  assert.deepEqual(
    grouped.map((p) => p.key),
    ['spot', 'grid', 'system', 'tax', 'vat', 'markup'],
  )
  assert.ok(Math.abs(grouped.find((p) => p.key === 'system')!.amount - 0.12) < 1e-9)
  assert.ok(Math.abs(avg.price - (1 + 0.428) * 1.25 - 0.04) < 1e-9)
})

test('subscriptions become kr per month and expired ones are skipped', () => {
  const now = Date.parse('2026-12-19T12:00Z')
  const payload = [
    {
      success: true,
      result: {
        subscriptions: [
          { price: 32, quantity: 1, periodType: 'P1M' },
          { price: 1, quantity: 2, periodType: 'P1D' },
          { price: 99, periodType: 'P1M', validToDate: '2026-01-01T00:00:00Z' },
        ],
      },
    },
  ]
  assert.ok(Math.abs(readFixed(payload, now) - (32 + 60.8)) < 1e-9)
  assert.equal(readFixed([{ success: true, result: {} }], now), 0)
})

test('usage costs each hour with its own quarters, ranks it within its day and prorates fixed fees', () => {
  const start = Date.parse('2026-11-30T23:00Z') // 1 Dec 00:00 in Denmark
  const prices = Array.from({ length: 24 }, (_, h) => [100, 400, 1000][h % 3]!)
  const history = series(
    prices.flatMap((p) => [p, p, p, p]),
    start,
  )
  const tariffs = [{ name: 'Nettarif', from: '2026-12-15T00:00', until: null, rates: [0.2] }]
  const pricing = historyPricing(tariffs, 'DK2', 4)
  const readings = [0, 1, 2].map((h) => ({ time: start + h * 3600000, kwh: 2 }))
  const { hours, unpriced } = costHours(
    [...readings, { time: start - 3600000, kwh: 5 }],
    history,
    pricing,
  )
  assert.equal(unpriced.length, 1)
  assert.deepEqual(
    hours.map((h) => h.level),
    [0, 1, 2],
  )
  assert.ok(Math.abs(hours[2]!.spot - 1 * 1.25 * 2) < 1e-9)
  assert.ok(Math.abs(hours[0]!.grid - 0.2 * 1.25 * 2) < 1e-9)
  assert.ok(Math.abs(hours[0]!.supplier - 0.04 * 2) < 1e-9)
  const [dec] = months(hours, [], [], 32, { markup: 4, monthly: 31 })
  assert.equal(dec!.key, '2026-12')
  assert.equal(dec!.kwh, 6)
  assert.ok(Math.abs(dec!.fixed - (32 * 1.25 + 31) / 31) < 1e-9)
  assert.equal(years([dec!])[0]!.key, '2026')
})

test('production CSP restricts browser connections to self and Eloverblik only', () => {
  const config = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8')
  assert.match(config, /"default-src 'self'"/)
  assert.match(config, /"script-src 'self'"/)
  assert.match(config, /"connect-src 'self' https:\/\/api\.eloverblik\.dk"/)
  assert.match(config, /"object-src 'none'"/)
  assert.match(config, /"base-uri 'self'"/)
  assert.match(config, /"form-action 'self'"/)
  assert.doesNotMatch(config, /unsafe-eval/)
})

test('SEO metadata, robots.txt, sitemap.xml and JSON-LD point to canonical stromplus.dk', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8')
  const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8')
  assert.match(html, /<link rel="canonical" href="https:\/\/stromplus\.dk\/" \/>/)
  assert.match(html, /property="og:url" content="https:\/\/stromplus\.dk\/"/)
  assert.match(robots, /Sitemap:\s*https:\/\/stromplus\.dk\/sitemap\.xml/)
  assert.match(sitemap, /<loc>https:\/\/stromplus\.dk\/<\/loc>/)
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  assert.ok(ld?.[1], 'JSON-LD script missing')
  const parsed = JSON.parse(ld[1]) as { '@graph': { '@type': string }[] }
  assert.ok(parsed['@graph'].some((item) => item['@type'] === 'WebApplication'))
  assert.ok(parsed['@graph'].some((item) => item['@type'] === 'FAQPage'))
})
