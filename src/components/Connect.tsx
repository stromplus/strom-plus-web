import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CircleAlert,
  CircleCheck,
  ClipboardPaste,
  Fingerprint,
  KeyRound,
  LoaderCircle,
  RefreshCcw,
  ShieldCheck,
  Unlink,
  ChevronDown,
  Circle,
  ChartColumn,
  ChartPie,
  Zap,
} from 'lucide-react'
import { connectCustomer } from '../lib/eloverblik.ts'
import type { Meter, Reading } from '../lib/eloverblik.ts'
import { clock, day, tomorrow } from '../lib/model.ts'
import { num, t, tx } from '../lib/i18n.ts'
import { TokenNote } from './Privacy.tsx'
import type { Tariff } from '../lib/pricing.ts'

type Client = Awaited<ReturnType<typeof connectCustomer>>
export type Link = {
  meter: Meter
  supplier: string
  gridOperator: string
  tariffs: Tariff[]
  fixed: number
  monthly: Reading[]
  hourly: Reading[]
  synced: number
}
type Step = {
  label: string
  state: 'wait' | 'run' | 'done' | 'fail'
  note?: string
}
const store = 'stromplus:eloverblik'
const legacyStore = 'prisur:eloverblik'
const labels = [
  'Token accepted by Eloverblik',
  'Electricity meter found',
  'Supplier and grid company',
  'Your grid tariffs',
  'Monthly consumption · 13 months',
  'Hourly consumption · 13 months',
]
const fresh = (): Step[] => labels.map((label) => ({ label, state: 'wait' }))
const message = (err: unknown) =>
  err instanceof TypeError || err instanceof SyntaxError || !(err instanceof Error)
    ? t('Could not reach Eloverblik. Check your connection and try again.')
    : err.message

export function useEloverblik() {
  const [link, setLink] = useState<Link>()
  const [steps, setSteps] = useState<Step[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [meters, setMeters] = useState<Meter[]>()
  const token = useRef('')
  const client = useRef<Client>(undefined)
  const remember = useRef(false)
  const mark = (i: number, state: Step['state'], note?: string) =>
    setSteps((all) =>
      all.map((s, j) => (j === i ? (note ? { ...s, state, note } : { ...s, state }) : s)),
    )

  async function sync(c: Client, meter: Meter) {
    setMeters(undefined)
    mark(1, 'done', meter.address || `Meter ending ${meter.id.slice(-4)}`)
    const now = Date.now()
    mark(2, 'run')
    const info = await c.details(meter.id).catch(() => undefined)
    mark(
      2,
      info?.gridOperator ? 'done' : 'fail',
      info?.gridOperator ? `${info.supplier || meter.supplier} · ${info.gridOperator}` : 'Not reported',
    )
    mark(3, 'run')
    let tariffs: Tariff[] = []
    let fixed = 0
    try {
      const charges = await c.charges(meter.id)
      tariffs = charges.tariffs
      fixed = charges.fixed
      mark(
        3,
        'done',
        `${tariffs.length} per-kWh charges${fixed ? ` · ${fixed.toFixed(0)} kr/month subscriptions` : ''}`,
      )
    } catch (err) {
      mark(3, 'fail', message(err))
    }
    mark(4, 'run')
    const [y, m] = day(now).split('-').map(Number)
    const from = new Date(Date.UTC(y!, m! - 13, 1)).toISOString().slice(0, 10)
    const monthly = await c.series(meter.id, from, tomorrow(now), 'Month').catch((err) => {
      mark(4, 'fail', message(err))
      return []
    })
    if (monthly.length) mark(4, 'done', `${monthly.length} months`)
    mark(5, 'run')
    const hourly = await c.series(meter.id, from, day(now), 'Hour').catch((err) => {
      mark(5, 'fail', message(err))
      return []
    })
    if (hourly.length) mark(5, 'done', `${hourly.length} hours`)
    setLink({
      meter,
      supplier: info?.supplier || meter.supplier,
      gridOperator: info?.gridOperator ?? '',
      tariffs,
      fixed,
      monthly,
      hourly,
      synced: Date.now(),
    })
    try {
      if (remember.current)
        sessionStorage.setItem(store, JSON.stringify({ token: token.current, meter: meter.id }))
    } catch {
      /* session storage is optional */
    }
  }

  async function connect(value: string, keep: boolean, preferred?: string) {
    if (busy) return
    const candidate = value.trim()
    if (!/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(candidate)) {
      setError('That doesn’t look like an Eloverblik token. It is a long code starting with “eyJ”.')
      return
    }
    setBusy(true)
    setError('')
    setSteps(fresh().map((s, i) => (i === 0 ? { ...s, state: 'run' } : s)))
    token.current = candidate
    remember.current = keep
    try {
      const c = await connectCustomer(candidate)
      client.current = c
      mark(0, 'done')
      const meter =
        c.meters.find((m) => m.id === preferred) ?? (c.meters.length === 1 ? c.meters[0] : undefined)
      if (meter) await sync(c, meter)
      else {
        mark(1, 'run', `${c.meters.length} meters. Choose one below.`)
        setMeters(c.meters)
      }
    } catch (err) {
      setError(message(err))
      setSteps((all) => all.map((s) => (s.state === 'run' ? { ...s, state: 'fail' } : s)))
    } finally {
      setBusy(false)
    }
  }

  async function choose(meter: Meter) {
    if (!client.current || busy) return
    setBusy(true)
    try {
      await sync(client.current, meter)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  function disconnect() {
    token.current = ''
    client.current = undefined
    setLink(undefined)
    setSteps([])
    setMeters(undefined)
    setError('')
    try {
      sessionStorage.removeItem(store)
      sessionStorage.removeItem(legacyStore)
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(store) ?? sessionStorage.getItem(legacyStore) ?? 'null',
      )
      if (saved && typeof saved.token === 'string') void connect(saved.token, true, saved.meter)
    } catch {
      /* ignore */
    }
  }, [])

  return {
    link,
    steps,
    busy,
    error,
    meters,
    connect,
    choose,
    disconnect,
    resync: () => void connect(token.current, remember.current, link?.meter.id),
  }
}
export type Eloverblik = ReturnType<typeof useEloverblik>

function Progress({ steps }: { steps: Step[] }) {
  return (
    <ol className="sync-steps" aria-live="polite">
      {steps.map((s) => (
        <li key={s.label} className={s.state}>
          {s.state === 'done' ? (
            <CircleCheck size={19} />
          ) : s.state === 'run' ? (
            <LoaderCircle size={19} className="spin" />
          ) : s.state === 'fail' ? (
            <CircleAlert size={19} />
          ) : (
            <Circle size={19} />
          )}
          <span>
            {t(s.label)}
            {s.note && <small>{s.note}</small>}
          </span>
        </li>
      ))}
    </ol>
  )
}

export function ConnectPanel({ eloverblik, privacy }: { eloverblik: Eloverblik; privacy: () => void }) {
  const { steps, busy, error, meters, connect, choose } = eloverblik
  const [value, setValue] = useState('')
  const [keep, setKeep] = useState(false)
  const [opened, setOpened] = useState(false)
  // Tokens only travel over HTTPS (or on this machine during development).
  const local =
    location.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  // Like Strøm+: after opening Eloverblik, pick up a copied token when the user comes back.
  useEffect(() => {
    if (!opened || !local) return
    const check = async () => {
      if (document.hidden) return
      try {
        const text = (await navigator.clipboard.readText()).trim()
        if (/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(text)) {
          setOpened(false)
          setValue('')
          void connect(text, keep)
        }
      } catch {
        /* no clipboard permission: the user pastes manually */
      }
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [opened, local, keep, connect])
  if (busy || meters)
    return (
      <section className="panel connect-progress">
        <h2>
          <LoaderCircle className={busy ? 'spin' : ''} />
          {t('Syncing with Eloverblik')}
        </h2>
        <Progress steps={steps} />
        {meters && (
          <div className="meter-choice">
            <b>{t('Which address is yours?')}</b>
            {meters.map((m) => (
              <button key={m.id} className="outline" disabled={busy} onClick={() => void choose(m)}>
                {m.label}
              </button>
            ))}
          </div>
        )}
      </section>
    )
  return (
    <section className="panel connect">
      <div className="connect-head">
        <span className="badge">
          <ShieldCheck size={15} /> {t('Secure · your data stays in this browser')}
        </span>
        <h2>{t('Connect your meter in 3 steps')}</h2>
        <p>
          {t(
            'You log in with MitID on Energinet’s own website, then copy a key (a “token”) back here. It takes about two minutes, once a year.',
          )}
        </p>
        <ul className="connect-gets">
          <li>
            <Zap size={16} />
            {tx(
              'Your exact price every hour, with your grid tariff',
              'Din præcise pris hver time, med din nettarif',
            )}
          </li>
          <li>
            <ChartColumn size={16} />
            {tx(
              'Your usage and costs per month and year',
              'Dit forbrug og dine udgifter pr. måned og år',
            )}
          </li>
          <li>
            <ChartPie size={16} />
            {tx(
              'Where the money went: spot, grid, tax, VAT',
              'Hvor pengene gik hen: spot, net, afgift, moms',
            )}
          </li>
        </ul>
      </div>
      <ol className="wizard">
        <li>
          <span className="num">1</span>
          <div>
            <b>{t('Log in to Eloverblik with MitID')}</b>
            <p>
              {t('Choose')} <em>Log på som privat</em> {t('and approve in your MitID app.')}
            </p>
            <a
              className="primary"
              href="https://eloverblik.dk/welcome"
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpened(true)}
            >
              <Fingerprint size={17} /> {t('Open Eloverblik')} <ArrowUpRight size={16} />
            </a>
          </div>
        </li>
        <li>
          <span className="num">2</span>
          <div>
            <b>{t('Create a token')}</b>
            <ol className="mini-steps">
              <li>
                {t('Open the menu')} <kbd>☰</kbd>
              </li>
              <li>
                {t('Choose')} <kbd>API-adgang</kbd>
                <small>{t('or Datadeling')}</small>
              </li>
              <li>
                {t('Press')} <kbd className="go">Opret token</kbd>
              </li>
              <li>
                {t('Name it')} <kbd className="plain">StrømPlus</kbd> {t('and confirm')}
              </li>
              <li>
                {t('Press')} <kbd className="copy">Kopier til udklipsholder</kbd>
              </li>
            </ol>
          </div>
        </li>
        <li>
          <span className="num">3</span>
          <div>
            <b>{t('Come back here')}</b>
            {opened && local && (
              <p className="auto-note">
                <LoaderCircle size={14} className="spin" />{' '}
                {t(
                  'Waiting for your token. When you return with it copied, we connect automatically (your browser may ask to allow clipboard access).',
                )}
              </p>
            )}
            {local ? (
              <form
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault()
                  void connect(value, keep)
                  setValue('')
                }}
              >
                <div className="paste">
                  <input
                    type="password"
                    aria-label={t('Eloverblik token')}
                    placeholder="eyJhbGciOi…"
                    autoComplete="off"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                  <button
                    type="button"
                    className="outline"
                    onClick={async () => {
                      try {
                        setValue((await navigator.clipboard.readText()).trim())
                      } catch {
                        /* clipboard permission denied: user pastes manually */
                      }
                    }}
                  >
                    <ClipboardPaste size={16} /> {t('Paste')}
                  </button>
                </div>
                <label className="check">
                  <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                  {t('Stay connected until I close this tab')}
                </label>
                <button className="primary" disabled={!value}>
                  <KeyRound size={17} /> {t('Connect and sync')}
                </button>
                <TokenNote privacy={privacy} />
              </form>
            ) : (
              <p>{t('Personal meter access needs a secure (HTTPS) connection.')}</p>
            )}
          </div>
        </li>
      </ol>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      {steps.length > 0 && error && <Progress steps={steps} />}
      <details className="faq">
        <summary>
          {t('Why can’t MitID connect automatically?')} <ChevronDown size={16} />
        </summary>
        <p>
          {t(
            'Only companies registered with Energinet as a third party can send you straight to MitID and receive your data via a consent screen. That needs a CVR number and an agreement. For a personal app, Energinet’s official route is the token you create yourself. It reads your consumption, meter details and tariffs. It can’t change anything, and you can delete it in Eloverblik at any time.',
          )}
        </p>
        <p>
          {t(
            'We never see your MitID login. The token goes only from this browser to api.eloverblik.dk. It is not saved unless you tick “Stay connected”, and then only until you close the tab.',
          )}
        </p>
      </details>
    </section>
  )
}

export function ConnectionCard({
  eloverblik,
  privacy,
}: {
  eloverblik: Eloverblik
  privacy: () => void
}) {
  const { link, busy, resync, disconnect, steps } = eloverblik
  if (!link) return null
  const failed = steps.filter((s) => s.state === 'fail')
  const area = link.meter.area
  return (
    <section className="panel side-card connection">
      <div className="side-head">
        <span className="pulse" aria-hidden="true" />
        <span className="badge ok">
          <CircleCheck size={14} /> {t('Connected to Eloverblik')}
        </span>
      </div>
      <h3>{link.meter.address || t('Your meter')}</h3>
      <small>{t('Meter ••••{id}', { id: link.meter.id.slice(-4) })}</small>
      <dl>
        <div>
          <dt>{t('Supplier')}</dt>
          <dd>{link.supplier || '—'}</dd>
        </div>
        <div>
          <dt>{t('Grid company')}</dt>
          <dd>{link.gridOperator || '—'}</dd>
        </div>
        <div>
          <dt>{t('Price area')}</dt>
          <dd>{area ? t(area === 'DK1' ? 'DK1 · West' : 'DK2 · East') : '—'}</dd>
        </div>
        <div>
          <dt>{t('Last sync')}</dt>
          <dd>
            {day(link.synced) === day(Date.now()) ? t('Today') : day(link.synced)} {clock(link.synced)}
          </dd>
        </div>
      </dl>
      {failed.length > 0 && (
        <p className="warning small">
          {t('Partly synced: {list}.', {
            list: failed.map((s) => t(s.label).toLowerCase()).join(', '),
          })}
        </p>
      )}
      <p className="token-mini">
        {tx(
          'Token kept in this tab only · never on our server.',
          'Token gemmes kun i denne fane · aldrig på vores server.',
        )}{' '}
        <button className="text-link" onClick={privacy}>
          {tx('Privacy', 'Privatliv')}
        </button>
      </p>
      <div className="side-actions">
        <button className="outline" disabled={busy} onClick={resync}>
          <RefreshCcw size={15} className={busy ? 'spin' : ''} /> {t('Sync')}
        </button>
        <button className="outline danger" onClick={disconnect}>
          <Unlink size={15} /> {t('Disconnect')}
        </button>
      </div>
    </section>
  )
}

export function SupplierCard({
  markup,
  monthly,
  change,
  fixedGrid,
  yearKwh,
}: {
  markup: number
  monthly: number
  change: (v: { markup?: number; monthly?: number }) => void
  fixedGrid?: number | undefined
  yearKwh?: number | undefined
}) {
  const set = markup > 0 || monthly > 0
  const perYear = (yearKwh ?? 0) * (markup / 100) + monthly * 12
  return (
    <section className="panel side-card supplier">
      <div className="supplier-head">
        <h3>{tx('Your supplier’s fees', 'Dit elselskabs gebyrer')}</h3>
        <span className={set ? 'chip ok' : 'chip'}>
          {set ? tx('Included', 'Medregnet') : tx('Not set · optional', 'Ikke sat · valgfrit')}
        </span>
      </div>
      <p>
        {tx(
          'Your supplier (Andel Energi, Norlys, OK…) adds two small charges on top of the spot price. Eloverblik doesn’t know them, so add them here to make your price and costs complete.',
          'Dit elselskab (Andel Energi, Norlys, OK…) lægger to små beløb oven i spotprisen. Eloverblik kender dem ikke, så skriv dem her for at gøre din pris og dine udgifter komplette.',
        )}
      </p>
      <label>
        <span className="field-title">
          {tx('Add-on per kWh', 'Tillæg pr. kWh')} <small>{tx('incl. VAT', 'inkl. moms')}</small>
        </span>
        <span className="unit-input">
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="0,00"
            value={markup ? markup / 100 : ''}
            onChange={(e) => change({ markup: Math.max(0, Number(e.target.value) || 0) * 100 })}
          />
          <span>kr/kWh</span>
        </span>
        <small>
          {tx(
            'On your bill: “Tillæg” or “Spottillæg”. Usually 0–0.10 kr.',
            'På regningen: “Tillæg” eller “Spottillæg”. Typisk 0–0,10 kr.',
          )}
        </small>
      </label>
      <label>
        <span className="field-title">
          {tx('Monthly subscription', 'Månedligt abonnement')}{' '}
          <small>{tx('incl. VAT', 'inkl. moms')}</small>
        </span>
        <span className="unit-input">
          <input
            type="number"
            min="0"
            step="1"
            placeholder="0"
            value={monthly || ''}
            onChange={(e) => change({ monthly: Math.max(0, Number(e.target.value) || 0) })}
          />
          <span>{t('kr/month')}</span>
        </span>
        <small>
          {tx(
            'On your bill: “Abonnement” under your supplier. Usually 0–40 kr.',
            'På regningen: “Abonnement” under elselskabet. Typisk 0–40 kr.',
          )}
        </small>
      </label>
      <div className="supplier-effect">
        <b>{tx('What changes', 'Hvad ændrer sig')}</b>
        <ul>
          <li>
            {tx(
              'The add-on is added to every hour on your price clock.',
              'Tillægget lægges på hver time i dit prisur.',
            )}
          </li>
          <li>
            {tx(
              'Your monthly costs include both, shown as “Supplier add-on” and “Fixed fees”.',
              'Dine månedlige udgifter indeholder begge, vist som “Elselskabets tillæg” og “Faste gebyrer”.',
            )}
          </li>
        </ul>
        {set && yearKwh ? (
          <p>
            {tx('For your', 'For dine')} <b>{num(yearKwh, 0)} kWh</b>{' '}
            {tx('a year that is about', 'om året er det cirka')} <b>{num(perYear, 0)} kr</b>{' '}
            {tx('a year.', 'om året.')}
          </p>
        ) : (
          <p>
            {tx(
              'Leave empty if unsure: everything else stays correct.',
              'Lad stå tomt, hvis du er i tvivl: alt andet er stadig korrekt.',
            )}
          </p>
        )}
      </div>
      {fixedGrid !== undefined && fixedGrid > 0 && (
        <small>
          {t('Grid subscription from Eloverblik: {kr} kr/month incl. VAT (added automatically).', {
            kr: num(fixedGrid * 1.25, 0),
          })}
        </small>
      )}
    </section>
  )
}

export function ConnectionStrip({ eloverblik, manage }: { eloverblik: Eloverblik; manage: () => void }) {
  const { link, busy, resync } = eloverblik
  if (!link) return null
  return (
    <div className="conn-strip">
      <span className="pulse" aria-hidden="true" />
      <b>{t('Connected')}</b>
      <span className="strip-text">
        {[link.meter.address, link.supplier, link.gridOperator].filter(Boolean).join(' · ')}
      </span>
      <span className="strip-time">{t('Synced {time}', { time: clock(link.synced) })}</span>
      <button className="icon" aria-label={t('Sync now')} disabled={busy} onClick={resync}>
        <RefreshCcw size={16} className={busy ? 'spin' : ''} />
      </button>
      <button className="link strong" onClick={manage}>
        {t('See your consumption & costs')} →
      </button>
    </div>
  )
}
