import { clock, day } from './model.ts'
import { areaForPostcode } from './pricing.ts'
import type { Tariff } from './pricing.ts'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function effectiveDate(value: unknown) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
    throw new Error('Invalid tariff date.')
  if (/(Z|[+-]\d\d:\d\d)$/i.test(value)) {
    const time = Date.parse(value)
    return `${day(time)}T${clock(time)}`
  }
  return value.slice(0, 16)
}

export function readCharges(payload: unknown, id: string): Tariff[] {
  if (
    !Array.isArray(payload) ||
    payload.length !== 1 ||
    !record(payload[0]) ||
    payload[0].success !== true
  ) {
    throw new Error('Eloverblik could not retrieve charges for this meter.')
  }
  const result = payload[0].result
  if (
    !record(result) ||
    result.meteringPointId !== id ||
    !Array.isArray(result.tariffs) ||
    !result.tariffs.length
  ) {
    throw new Error('No matching tariffs. Check the meter’s connection in Eloverblik.')
  }
  return result.tariffs.map((tariff: unknown) => {
    if (
      !record(tariff) ||
      !Array.isArray(tariff.prices) ||
      ![1, 24, 96].includes(tariff.prices.length)
    ) {
      throw new Error('A tariff has an unsupported schedule. Use the manual estimate instead.')
    }
    const entries = tariff.prices
      .map((item: unknown) => {
        if (
          !record(item) ||
          typeof item.price !== 'number' ||
          !Number.isFinite(item.price) ||
          !/^\d+$/.test(String(item.position))
        )
          throw new Error('Incomplete meter tariff.')
        return { position: Number(item.position), price: item.price }
      })
      .sort((a, b) => a.position - b.position)
    const first = entries[0]!.position
    if ((first !== 0 && first !== 1) || entries.some((entry, i) => entry.position !== first + i)) {
      throw new Error('Missing or duplicate tariff intervals. No estimate calculated.')
    }
    return {
      name: typeof tariff.name === 'string' ? tariff.name : 'Meter tariff',
      from: effectiveDate(tariff.validFromDate) ?? '',
      until: effectiveDate(tariff.validToDate),
      rates: entries.map((entry) => entry.price),
    }
  })
}

async function request(path: string, token: string, meter?: string): Promise<unknown> {
  const options: RequestInit = {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(meter ? { 'Content-Type': 'application/json' } : {}),
    },
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(60000),
  }
  if (meter) {
    options.method = 'POST'
    options.body = JSON.stringify({ meteringPoints: { meteringPoint: [meter] } })
  }
  const response = await fetch(`https://api.eloverblik.dk/customerapi/api/${path}`, options)
  if (response.status === 429 || response.status === 503)
    throw new Error('Eloverblik is busy. Wait one minute before trying again.')
  if (!response.ok)
    throw new Error(
      `Eloverblik returned ${response.status}. Check your customer API token and permissions.`,
    )
  const data: unknown = await response.json()
  if (!record(data) || data.success === false || data.result == null)
    throw new Error('Eloverblik rejected this request. Check your customer API access.')
  return data.result
}

// Active subscriptions (abonnementer) as kr per month before VAT; daily ones scaled to a month.
export function readFixed(payload: unknown, now = Date.now()): number {
  const result = Array.isArray(payload) && record(payload[0]) ? payload[0].result : undefined
  if (!record(result) || !Array.isArray(result.subscriptions)) return 0
  let monthly = 0
  for (const s of result.subscriptions) {
    if (!record(s)) continue
    const until = typeof s.validToDate === 'string' ? Date.parse(s.validToDate) : NaN
    if (Number.isFinite(until) && until < now) continue
    const price = Number(s.price)
    if (!Number.isFinite(price)) continue
    const quantity = Math.max(1, Number(s.quantity) || 1)
    monthly += price * quantity * (s.periodType === 'P1D' ? 30.4 : 1)
  }
  return monthly
}

export type Reading = { time: number; kwh: number }
const steps: Record<string, number> = { PT15M: 900000, PT1H: 3600000, P1D: 86400000 }

// MyEnergyData market documents → readings sorted by time. Months are labelled at noon UTC.
export function readSeries(payload: unknown): Reading[] {
  if (!Array.isArray(payload) || !payload.length) throw new Error('Eloverblik returned no consumption.')
  const result = new Map<number, number>()
  for (const item of payload) {
    if (!record(item) || item.success !== true || !record(item.MyEnergyData_MarketDocument))
      throw new Error('Eloverblik could not retrieve consumption for this meter.')
    const series = item.MyEnergyData_MarketDocument.TimeSeries
    if (!Array.isArray(series)) continue
    for (const s of series) {
      if (!record(s) || !Array.isArray(s.Period)) continue
      for (const period of s.Period) {
        if (!record(period) || !record(period.timeInterval) || !Array.isArray(period.Point)) continue
        const begin = Date.parse(String(period.timeInterval.start))
        const resolution = String(period.resolution)
        if (!Number.isFinite(begin)) continue
        for (const point of period.Point) {
          if (!record(point)) continue
          const position = Number(point.position)
          const kwh = Number(point['out_Quantity.quantity'])
          if (!Number.isInteger(position) || position < 1 || !Number.isFinite(kwh)) continue
          let time: number
          if (steps[resolution]) time = begin + (position - 1) * steps[resolution]!
          else if (resolution === 'P1M') {
            const [y, m] = day(begin + 43200000)
              .split('-')
              .map(Number)
            time = Date.UTC(y!, m! - 1 + position - 1, 1, 12)
          } else continue
          result.set(time, (result.get(time) ?? 0) + kwh)
        }
      }
    }
  }
  return [...result].map(([time, kwh]) => ({ time, kwh })).sort((a, b) => a.time - b.time)
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export type Meter = {
  id: string
  area: ReturnType<typeof areaForPostcode>
  supplier: string
  address: string
  label: string
}

export async function connectCustomer(token: string) {
  const access = await request('token', token)
  if (typeof access !== 'string' || !access) throw new Error('Eloverblik did not authorize the request.')
  const result = await request('meteringpoints/meteringpoints?includeAll=false', access)
  if (!Array.isArray(result)) throw new Error('Unexpected meter list from Eloverblik.')
  const meters: Meter[] = result.flatMap((m: unknown) => {
    if (!record(m) || m.isMovedOut || m.typeOfMP !== 'E17' || typeof m.meteringPointId !== 'string')
      return []
    const area = areaForPostcode(String(m.postcode))
    const id = m.meteringPointId
    const street = [text(m.streetName), text(m.buildingNumber)].filter(Boolean).join(' ')
    const town = [text(m.postcode), text(m.cityName)].filter(Boolean).join(' ')
    const address = [street, town].filter(Boolean).join(', ')
    return [
      {
        id,
        area,
        address,
        supplier: text(m.balanceSupplierName),
        label: `${address || 'Meter'} · …${id.slice(-4)}`,
      },
    ]
  })
  if (!meters.length)
    throw new Error('No active household consumption meter found. Link one in Eloverblik first.')
  return {
    meters,
    async details(id: string) {
      const data = await request('meteringpoints/meteringpoint/getdetails', access, id)
      const item = Array.isArray(data) ? data[0] : undefined
      const info = record(item) && item.success === true && record(item.result) ? item.result : {}
      return { gridOperator: text(info.gridOperatorName), supplier: text(info.balanceSupplierName) }
    },
    async charges(id: string) {
      const data = await request('meteringpoints/meteringpoint/getcharges', access, id)
      return { tariffs: readCharges(data, id), fixed: readFixed(data) }
    },
    async series(id: string, from: string, to: string, aggregation: 'Hour' | 'Month') {
      const data = await request(`meterdata/gettimeseries/${from}/${to}/${aggregation}`, access, id)
      return readSeries(data)
    },
  }
}
