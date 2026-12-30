import { day, quarter, tomorrow } from '../src/lib/model.ts'
import type { Market } from '../src/lib/model.ts'
import type { Grid } from '../src/lib/pricing.ts'

export function cached<T>(load: () => Promise<T>, ttl: number) {
  let pending: Promise<T> | undefined,
    expires = 0
  return () => {
    if (!pending || Date.now() >= expires) {
      expires = Infinity
      pending = load().then(
        (value) => {
          expires = Date.now() + ttl
          return value
        },
        (err) => {
          pending = undefined
          throw err
        },
      )
    }
    return pending
  }
}

export async function market(): Promise<Market> {
  const now = Date.now()
  const params = new URLSearchParams({
    start: day(now),
    end: tomorrow(Date.parse(tomorrow(now) + 'T12:00Z')),
    filter: JSON.stringify({ PriceArea: ['DK1', 'DK2'] }),
    limit: '0',
    sort: 'TimeUTC asc',
  })
  type Row = { TimeUTC: string; PriceArea: string; DayAheadPriceDKK: number }
  const response = await fetch(`https://api.energidataservice.dk/dataset/DayAheadPrices?${params}`, {
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok) throw new Error(`Energinet returned HTTP ${response.status}`)
  const data: { records: Row[] } = await response.json()
  const result: Market = { DK1: [], DK2: [] }
  for (const row of data.records) {
    const area = row.PriceArea,
      time = Date.parse(row.TimeUTC.replace(/Z?$/, 'Z'))
    if (
      (area === 'DK1' || area === 'DK2') &&
      time % quarter === 0 &&
      Number.isFinite(row.DayAheadPriceDKK)
    ) {
      result[area].push({ time, price: row.DayAheadPriceDKK })
    }
  }
  if (!result.DK1.length || !result.DK2.length) throw new Error('Missing electricity data')
  return result
}

export async function grids(): Promise<Grid[]> {
  const now = Date.now()
  const start = day(now),
    end = tomorrow(now)
  const params = new URLSearchParams({
    filter: JSON.stringify({ ChargeType: ['D03'], Note: ['Nettarif C'] }),
    end: tomorrow(Date.parse(end + 'T12:00Z')),
    limit: '0',
    sort: 'ValidFrom desc',
  })
  const response = await fetch(`https://api.energidataservice.dk/dataset/DatahubPricelist?${params}`, {
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new Error(`DataHub tariff request returned HTTP ${response.status}`)
  const data: { records: Record<string, unknown>[] } = await response.json()
  const result = new Map<string, Grid>()
  for (const row of data.records) {
    if (
      row.ChargeType !== 'D03' ||
      row.Note !== 'Nettarif C' ||
      typeof row.ValidFrom !== 'string' ||
      typeof row.ChargeOwner !== 'string' ||
      typeof row.GLN_Number !== 'string' ||
      typeof row.ChargeTypeCode !== 'string'
    )
      continue
    const from = row.ValidFrom.slice(0, 10)
    const until = typeof row.ValidTo === 'string' ? row.ValidTo.slice(0, 10) : null
    if (from > end || (until && until <= start)) continue
    const count = row.ResolutionDuration === 'PT1H' ? 24 : row.ResolutionDuration === 'P1D' ? 1 : 0
    const rates = Array.from({ length: count }, (_, i) => row[`Price${i + 1}`])
    if (!count || !rates.every((v): v is number => typeof v === 'number' && Number.isFinite(v))) continue
    const id = `${row.GLN_Number}:${row.ChargeTypeCode}`
    const grid: Grid = result.get(id) ?? { id, name: row.ChargeOwner, tariffs: [] }
    grid.tariffs.push({ from, until, name: row.ChargeOwner, rates })
    result.set(id, grid)
  }
  if (!result.size) throw new Error('No current residential tariffs from DataHub')
  return [...result.values()].sort((a, b) => a.name.localeCompare(b.name, 'da'))
}

// Last `days` full days plus today, for costing metered consumption.
export async function history(area: 'DK1' | 'DK2', days: number) {
  const now = Date.now()
  const params = new URLSearchParams({
    start: day(now - days * 86400000),
    end: tomorrow(now),
    filter: JSON.stringify({ PriceArea: [area] }),
    columns: 'TimeUTC,DayAheadPriceDKK',
    limit: '0',
    sort: 'TimeUTC asc',
  })
  const response = await fetch(`https://api.energidataservice.dk/dataset/DayAheadPrices?${params}`, {
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok) throw new Error(`Energinet returned HTTP ${response.status}`)
  const data: { records: { TimeUTC: string; DayAheadPriceDKK: number }[] } = await response.json()
  return data.records.flatMap((row) => {
    const time = Date.parse(row.TimeUTC.replace(/Z?$/, 'Z'))
    return time % quarter === 0 && Number.isFinite(row.DayAheadPriceDKK)
      ? [{ time, price: row.DayAheadPriceDKK }]
      : []
  })
}
