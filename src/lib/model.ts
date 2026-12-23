export type Area = 'DK1' | 'DK2'
export type Position = { lat: number; lon: number }
export type Slot = { time: number; price: number }
export type Market = Record<Area, Slot[]>
export type Settings = { area: Area; dark: boolean }
export const defaults: Settings = {
  area: 'DK2',
  dark: false,
}
export const quarter = 900_000
const zone = 'Europe/Copenhagen'
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short' })
const clockFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
})
export const day = (ms: number) => dayFormat.format(ms)
export const clock = (ms: number) => clockFormat.format(ms)
export const slotAt = (ms: number) => Math.floor(ms / quarter) * quarter
export const tomorrow = (ms: number) => day(Date.parse(day(ms) + 'T12:00:00Z') + 86400000)

export function localHour(ms: number) {
  const [hour, minute] = clock(ms).split(':').map(Number)
  return hour! + minute! / 60
}

// NOAA's short solar equations, as in Strøm+. Convert each UTC event separately for DST.
export function daylight(date: string, { lat, lon }: Position) {
  const midnight = Date.parse(`${date}T00:00Z`)
  const year = new Date(midnight).getUTCFullYear()
  const days = (midnight - Date.UTC(year, 0, 1)) / 86400000
  const phase = (2 * Math.PI * (days + 0.5)) / 365
  const { sin, cos, acos, PI } = Math
  const correction =
    229.18 *
    (0.000075 +
      0.001868 * cos(phase) -
      0.032077 * sin(phase) -
      0.014615 * cos(2 * phase) -
      0.040849 * sin(2 * phase))
  const declination =
    0.006918 -
    0.399912 * cos(phase) +
    0.070257 * sin(phase) -
    0.006758 * cos(2 * phase) +
    0.000907 * sin(2 * phase) -
    0.002697 * cos(3 * phase) +
    0.00148 * sin(3 * phase)
  const latitude = (lat * PI) / 180
  const ratio =
    (cos((90.833 * PI) / 180) - sin(latitude) * sin(declination)) / (cos(latitude) * cos(declination))
  const halfDay = (acos(Math.min(1, Math.max(-1, ratio))) * 720) / PI
  const noon = 720 - 4 * lon - correction
  return {
    rise: midnight + Math.round(noon - halfDay) * 60000,
    set: midnight + Math.round(noon + halfDay) * 60000,
  }
}

export function dialTimes(slots: Slot[], now: number) {
  const prices = new Map(slots.map((s) => [s.time, s]))
  return Array.from({ length: 96 }, (_, index) => {
    const time = slotAt(now) + index * quarter
    return { time, slot: prices.get(time) }
  })
}

// Resolve Danish wall time independently of the device's zone and price coverage.
// On the autumn changeover, meet the first occurrence of a repeated deadline.
export function finishLimit(now: number, date: string, time: string) {
  if (date !== day(now) && date !== tomorrow(now)) return
  const wall = Date.parse(`${date}T${time}:00Z`)
  if (!Number.isFinite(wall)) return
  return [wall - 7200000, wall - 3600000].find((t) => day(t) === date && clock(t) === time)
}

export function cheapest(slots: Slot[], count: number, start: number, deadline = Infinity) {
  let best: Slot | undefined
  let sum = 0,
    run = 0
  for (const [i, slot] of slots.entries()) {
    if (slot.time < start || slot.time + quarter > deadline) continue
    if (slots[i - 1]?.time !== slot.time - quarter) {
      sum = 0
      run = 0
    }
    sum += slot.price
    if (++run > count) sum -= slots[i - count]!.price
    if (run >= count && (!best || sum / count < best.price - 1e-9)) {
      best = { time: slots[i - count + 1]!.time, price: sum / count }
    }
  }
  return best
}

export function planRun(slots: Slot[], now: number, count: number, deadline: number, kwh: number) {
  if (!Number.isInteger(count) || count < 1 || !Number.isFinite(kwh) || kwh <= 0) return
  const start = Math.ceil(now / quarter) * quarter
  const duration = count * quarter
  const best = cheapest(slots, count, start, deadline)
  if (!best) return
  const first = cheapest(slots, count, start, start + duration)
  const cost = best.price * kwh
  return {
    start: best.time,
    end: best.time + duration,
    cost,
    rate: best.price,
    comparison: first && {
      start,
      cost: first.price * kwh,
      saving: Math.max(0, (first.price - best.price) * kwh),
    },
  }
}

// Cheapest individual quarters before the deadline, for loads that may pause (smart EV charging).
export function flexibleRun(slots: Slot[], now: number, count: number, deadline: number, kwh: number) {
  if (!Number.isInteger(count) || count < 1 || !Number.isFinite(kwh) || kwh <= 0) return
  const start = Math.ceil(now / quarter) * quarter
  const open = slots.filter((s) => s.time >= start && s.time + quarter <= deadline)
  if (open.length < count) return
  const chosen = [...open]
    .sort((a, b) => a.price - b.price || a.time - b.time)
    .slice(0, count)
    .sort((a, b) => a.time - b.time)
  const windows: { start: number; end: number }[] = []
  for (const s of chosen) {
    const last = windows.at(-1)
    if (last && last.end === s.time) last.end += quarter
    else windows.push({ start: s.time, end: s.time + quarter })
  }
  const rate = chosen.reduce((sum, s) => sum + s.price, 0) / count
  const first = open.slice(0, count)
  const asap = first.every((s, i) => s.time === start + i * quarter)
    ? first.reduce((sum, s) => sum + s.price, 0) / count
    : undefined
  return {
    windows,
    start: chosen[0]!.time,
    end: chosen.at(-1)!.time + quarter,
    rate,
    cost: rate * kwh,
    comparison:
      asap === undefined
        ? undefined
        : { start, cost: asap * kwh, saving: Math.max(0, (asap - rate) * kwh) },
  }
}

// Next-best contiguous starts that don't overlap the chosen one or each other.
export function alternatives(
  slots: Slot[],
  now: number,
  count: number,
  deadline: number,
  taken: number,
  n = 3,
) {
  const start = Math.ceil(now / quarter) * quarter
  const options: Slot[] = []
  for (const [i, slot] of slots.entries()) {
    if (slot.time < start || slot.time + count * quarter > deadline) continue
    const run = slots.slice(i, i + count)
    if (run.length < count || run.some((s, j) => s.time !== slot.time + j * quarter)) continue
    options.push({ time: slot.time, price: run.reduce((sum, s) => sum + s.price, 0) / count })
  }
  const picked: Slot[] = []
  const span = count * quarter
  for (const option of options.sort((a, b) => a.price - b.price)) {
    if (picked.length >= n) break
    const clash = [taken, ...picked.map((p) => p.time)].some((t) => Math.abs(t - option.time) < span)
    if (!clash) picked.push(option)
  }
  return picked.sort((a, b) => a.time - b.time)
}

export type EV = { battery: number; from: number; to: number; charger: number }
// Energy drawn from the grid (≈10% charging loss) and whole quarters needed at the charger's power.
export function evNeed({ battery, from, to, charger }: EV) {
  if (!(battery > 0) || !(charger > 0) || !(to > from)) return
  const kwh = (battery * (Math.min(100, to) - Math.max(0, from))) / 100 / 0.9
  return { kwh, quarters: Math.max(1, Math.ceil((kwh / charger) * 4)) }
}

// Average price of a contiguous run that starts exactly at `start`.
export function runAt(slots: Slot[], start: number, count: number) {
  const i = slots.findIndex((s) => s.time === start)
  const run = i < 0 ? [] : slots.slice(i, i + count)
  if (run.length < count || run.some((s, j) => s.time !== start + j * quarter)) return
  return run.reduce((t, s) => t + s.price, 0) / count
}
