import { clock, day, localHour } from './model.ts'
import type { Area, Slot } from './model.ts'

export type Mode = 'spot' | 'estimate' | 'meter'
export type Profile = {
  area: Area
  gridId: string
  supplier: string
  tariff: number
  markup: number
}
export type Tariff = {
  name: string
  from: string
  until: string | null
  rates: number[]
}
export type Grid = { id: string; name: string; tariffs: Tariff[] }
export type MeterPlan = { area: Area; supplier: string; markup: number; tariffs: Tariff[] }
export type Pricing =
  | { mode: 'spot'; vat: boolean }
  | { mode: 'estimate'; profile: Profile; grid?: Grid | undefined }
  | { mode: 'meter'; meter: MeterPlan }
export type PricedSlot = Slot & {
  spot: number
  extras: { name: string; amount: number }[]
  vat: number
  markup: number
}

export function areaForPostcode(postcode: string): Area | undefined {
  if (!/^[1-9]\d{3}$/.test(postcode)) return
  return Number(postcode) < 5000 ? 'DK2' : 'DK1'
}

// Ordinary household rates, before VAT. Sources: Energinet and Skattestyrelsen (see README).
export function nationalRates(date: string) {
  const year = date.slice(0, 4)
  if (year !== '2026' && year !== '2027') return
  return [
    { name: 'Energinet', amount: year === '2026' ? 0.115 : 0.105 },
    { name: 'Electricity tax', amount: 0.008 },
  ]
}

function applicable(tariffs: Tariff[], time: number) {
  const stamp = `${day(time)}T${clock(time)}`
  const extras = []
  for (const tariff of tariffs) {
    if (stamp < tariff.from || (tariff.until && stamp >= tariff.until)) continue
    const position = Math.floor((localHour(time) * tariff.rates.length) / 24)
    const amount = tariff.rates[position]
    if (amount === undefined || !Number.isFinite(amount)) return
    extras.push({ name: tariff.name, amount })
  }
  return extras.length ? extras : undefined
}

export function priceSlot(slot: Slot, pricing: Pricing): PricedSlot | undefined {
  const spot = slot.price / 1000
  let extras: PricedSlot['extras'] = []
  let markup = 0
  if (pricing.mode === 'estimate') {
    const { profile, grid } = pricing
    markup = profile.markup / 100
    if (profile.gridId) {
      if (grid?.id !== profile.gridId) return
      const local = applicable(grid.tariffs, slot.time)
      const national = nationalRates(day(slot.time))
      if (!local || local.length !== 1 || !national) return
      extras = [...local, ...national]
    } else {
      extras = [{ name: 'Grid & taxes (manual)', amount: profile.tariff / 100 }]
    }
  } else if (pricing.mode === 'meter') {
    const linked = applicable(pricing.meter.tariffs, slot.time)
    if (!linked) return
    extras = linked
    markup = pricing.meter.markup / 100
  }
  const net = extras.reduce((sum, item) => sum + item.amount, spot)
  const vat = pricing.mode === 'spot' && !pricing.vat ? 0 : net * 0.25
  return { time: slot.time, spot, extras, vat, markup, price: net + vat + markup }
}

export type Part = {
  key: 'spot' | 'grid' | 'system' | 'tax' | 'vat' | 'markup'
  name: string
  amount: number
}
export const partColors: Record<Part['key'], string> = {
  spot: 'var(--c-spot)',
  grid: 'var(--c-grid)',
  system: 'var(--c-system)',
  tax: 'var(--c-tax)',
  vat: 'var(--c-vat)',
  markup: 'var(--c-markup)',
}

function kind(name: string): Part['key'] {
  if (/afgift|tax/i.test(name)) return 'tax'
  if (/energinet|system|transmission/i.test(name)) return 'system'
  return 'grid'
}

// Price components grouped for charts; amounts in DKK/kWh, VAT shown separately.
export function parts(slot: PricedSlot): Part[] {
  const result: Part[] = [{ key: 'spot', name: 'Spot price', amount: slot.spot }]
  for (const extra of slot.extras) {
    const key = kind(extra.name)
    const label =
      key === 'grid' ? 'Grid tariff' : key === 'system' ? 'Energinet tariffs' : 'Electricity tax'
    const same = result.find((p) => p.key === key)
    if (same) same.amount += extra.amount
    else result.push({ key, name: label, amount: extra.amount })
  }
  if (slot.vat) result.push({ key: 'vat', name: 'VAT 25%', amount: slot.vat })
  if (slot.markup) result.push({ key: 'markup', name: 'Supplier markup', amount: slot.markup })
  return result
}

export function averageSlot(slots: PricedSlot[]): PricedSlot | undefined {
  const first = slots[0]
  if (!first) return
  const mean = (pick: (s: PricedSlot) => number) => slots.reduce((t, s) => t + pick(s), 0) / slots.length
  const names = [...new Set(slots.flatMap((s) => s.extras.map((e) => e.name)))]
  return {
    time: first.time,
    spot: mean((s) => s.spot),
    vat: mean((s) => s.vat),
    markup: mean((s) => s.markup),
    price: mean((s) => s.price),
    extras: names.map((name) => ({
      name,
      amount: mean((s) => s.extras.filter((e) => e.name === name).reduce((t, e) => t + e.amount, 0)),
    })),
  }
}
