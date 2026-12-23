import { day, localHour, quarter } from './model.ts'
import type { Area, Slot } from './model.ts'
import type { Reading } from './eloverblik.ts'
import { priceSlot } from './pricing.ts'
import type { Pricing, Tariff } from './pricing.ts'

export type Level = 0 | 1 | 2
// Costs in kr incl. VAT for one metered hour.
export type Hour = {
  time: number
  kwh: number
  spot: number
  grid: number
  supplier: number
  level: Level
}
export type Bucket = {
  key: string
  start: number
  kwh: number
  cost: number
  spot: number
  grid: number
  supplier: number
  fixed: number
  levels: number[]
  levelCost: number[]
  priced: number
  months: number
}
export type Supplier = { markup: number; monthly: number }

// Eloverblik only returns current tariffs, so past hours use them too (one version per charge). Markup in øre.
export function historyPricing(tariffs: Tariff[], area: Area, markup: number): Pricing {
  const latest = new Map<string, Tariff>()
  for (const t of tariffs) if ((latest.get(t.name)?.from ?? '') <= t.from) latest.set(t.name, t)
  return {
    mode: 'meter',
    meter: {
      area,
      supplier: '',
      markup,
      tariffs: [...latest.values()].map((t) => ({ ...t, from: '', until: null })),
    },
  }
}

// Prices each metered hour from its four quarters; level = cheapest, middle or dearest third of its own day.
export function costHours(readings: Reading[], history: Slot[], pricing: Pricing) {
  const byHour = new Map<number, { spot: number; extras: number; markup: number; price: number }>()
  const quarters = new Map(history.map((s) => [s.time, s]))
  for (const s of history) {
    if (s.time % 3600000) continue
    const four = [0, 1, 2, 3].map((i) => {
      const q = quarters.get(s.time + i * quarter)
      return q && priceSlot(q, pricing)
    })
    if (four.some((q) => !q)) continue
    const mean = (f: (q: NonNullable<(typeof four)[number]>) => number) =>
      four.reduce((t, q) => t + f(q!), 0) / 4
    byHour.set(s.time, {
      spot: mean((q) => q.spot),
      extras: mean((q) => q.extras.reduce((t, e) => t + e.amount, 0)),
      markup: mean((q) => q.markup),
      price: mean((q) => q.price),
    })
  }
  const thresholds = new Map<string, [number, number]>()
  const perDay = new Map<string, number[]>()
  for (const [time, p] of byHour) {
    const list = perDay.get(day(time)) ?? []
    list.push(p.price)
    perDay.set(day(time), list)
  }
  for (const [d, list] of perDay) {
    const sorted = list.sort((a, b) => a - b)
    thresholds.set(d, [
      sorted[Math.floor(sorted.length / 3)]!,
      sorted[Math.max(0, Math.floor((2 * sorted.length) / 3) - 1)]!,
    ])
  }
  const hours: Hour[] = []
  const unpriced: Reading[] = []
  for (const r of readings) {
    const p = byHour.get(r.time)
    const [low, high] = thresholds.get(day(r.time)) ?? [0, 0]
    if (!p) {
      unpriced.push(r)
      continue
    }
    hours.push({
      time: r.time,
      kwh: r.kwh,
      spot: p.spot * 1.25 * r.kwh,
      grid: p.extras * 1.25 * r.kwh,
      supplier: p.markup * r.kwh,
      level: p.price < low ? 0 : p.price > high ? 2 : 1,
    })
  }
  return { hours, unpriced }
}

const daysIn = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate()
}

// Month buckets from priced hours; months without hourly data fall back to the monthly series (kWh only).
// Fixed fees: grid subscriptions (before VAT) + supplier monthly fee, prorated by days with data.
export function months(
  hours: Hour[],
  unpriced: Reading[],
  monthly: Reading[],
  fixedGrid: number,
  supplier: Supplier,
): Bucket[] {
  const map = new Map<string, Bucket & { dayset: Set<string> }>()
  const get = (time: number) => {
    const key = day(time).slice(0, 7)
    let b = map.get(key)
    if (!b) {
      b = {
        key,
        start: Date.parse(key + '-01T12:00Z'),
        kwh: 0,
        cost: 0,
        spot: 0,
        grid: 0,
        supplier: 0,
        fixed: 0,
        levels: [0, 0, 0],
        levelCost: [0, 0, 0],
        priced: 0,
        months: 0,
        dayset: new Set(),
      }
      map.set(key, b)
    }
    b.dayset.add(day(time))
    return b
  }
  for (const h of hours) {
    const b = get(h.time)
    const cost = h.spot + h.grid + h.supplier
    b.kwh += h.kwh
    b.priced += h.kwh
    b.spot += h.spot
    b.grid += h.grid
    b.supplier += h.supplier
    b.cost += cost
    b.levels[h.level]! += h.kwh
    b.levelCost[h.level]! += cost
  }
  for (const r of unpriced) get(r.time).kwh += r.kwh
  for (const m of monthly) {
    const key = day(m.time).slice(0, 7)
    if (map.has(key)) continue
    const b = get(m.time)
    b.kwh = m.kwh
    b.dayset = new Set(Array.from({ length: daysIn(key) }, (_, i) => `${key}-${i}`))
  }
  const fee = fixedGrid * 1.25 + supplier.monthly
  return [...map.values()]
    .sort((a, b) => a.start - b.start)
    .map(({ dayset, ...b }) => {
      const share = Math.min(1, dayset.size / daysIn(b.key))
      return { ...b, months: share, fixed: fee * share }
    })
}

export function years(list: Bucket[]): Bucket[] {
  const map = new Map<string, Bucket>()
  for (const m of list) {
    const key = m.key.slice(0, 4)
    const y = map.get(key)
    if (!y) {
      map.set(key, {
        ...m,
        key,
        start: Date.parse(key + '-07-01T12:00Z'),
        levels: [...m.levels],
        levelCost: [...m.levelCost],
      })
      continue
    }
    for (const f of ['kwh', 'cost', 'spot', 'grid', 'supplier', 'fixed', 'priced', 'months'] as const)
      y[f] += m[f]
    m.levels.forEach((v, i) => (y.levels[i]! += v))
    m.levelCost.forEach((v, i) => (y.levelCost[i]! += v))
  }
  return [...map.values()]
}

export function total(list: Bucket[], key = 'all'): Bucket {
  const empty: Bucket = {
    key,
    start: list[0]?.start ?? 0,
    kwh: 0,
    cost: 0,
    spot: 0,
    grid: 0,
    supplier: 0,
    fixed: 0,
    levels: [0, 0, 0],
    levelCost: [0, 0, 0],
    priced: 0,
    months: 0,
  }
  return years(list.map((b) => ({ ...b, key: 'all' })))[0] ?? empty
}

// Typical day (kWh per local hour) and peak share over the most recent 30 days of readings.
export function profile(readings: Reading[]) {
  const last = readings.at(-1)?.time ?? 0
  const recent = readings.filter((r) => r.time > last - 30 * 86400000)
  const sums = Array<number>(24).fill(0)
  const counts = Array<number>(24).fill(0)
  let all = 0,
    peak = 0
  for (const r of recent) {
    const h = Math.floor(localHour(r.time))
    sums[h]! += r.kwh
    counts[h]! += 1
    all += r.kwh
    if (h >= 17 && h < 21) peak += r.kwh
  }
  return { hours: sums.map((s, i) => (counts[i] ? s / counts[i]! : 0)), peakShare: all ? peak / all : 0 }
}
