import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Database, Gauge, Moon, RefreshCw, Sun, Zap } from 'lucide-react'
import { Electricity, PriceTabs, SpotOptions } from './components/Prices.tsx'
import type { PriceMode } from './components/Prices.tsx'
import { Explainer } from './components/Explainer.tsx'
import {
  ConnectionCard,
  ConnectionStrip,
  ConnectPanel,
  SupplierCard,
  useEloverblik,
} from './components/Connect.tsx'
import { UsageDashboard } from './components/Usage.tsx'
import { Privacy } from './components/Privacy.tsx'
import { tx } from './lib/i18n.ts'
import { clock, defaults, day } from './lib/model.ts'
import type { Market, Settings, Slot } from './lib/model.ts'
import { priceSlot } from './lib/pricing.ts'
import type { Grid, Pricing } from './lib/pricing.ts'
import { dateText, setLang, t } from './lib/i18n.ts'
import type { Lang } from './lib/i18n.ts'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/plus-jakarta-sans'
import './style.css'

const key = 'stromplus:settings'
const legacyKey = 'prisur:settings'
type Preferences = Settings & {
  vat?: boolean
  markup?: number
  monthly?: number
  gridId?: string
  lang?: Lang
}
function loadSettings(): Preferences {
  try {
    const stored = localStorage.getItem(key) ?? localStorage.getItem(legacyKey)
    if (!stored) return defaults
    const { area, dark, vat, markup, monthly, gridId, lang } = JSON.parse(stored)
    if (!['DK1', 'DK2'].includes(area) || typeof dark !== 'boolean')
      throw new Error('Invalid electricity preferences')
    return {
      area,
      dark,
      vat: vat !== false,
      markup: Number.isFinite(markup) && markup >= 0 ? markup : 0,
      monthly: Number.isFinite(monthly) && monthly >= 0 ? monthly : 0,
      gridId: typeof gridId === 'string' ? gridId : '',
      lang: lang === 'da' ? 'da' : 'en',
    }
  } catch (error) {
    console.warn('Using default electricity preferences', error)
    return defaults
  }
}

function useData<T>(path: string, interval: number, enabled = true) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let retryTimer = 0
    async function load() {
      try {
        const response = await fetch(path, { signal: controller.signal })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const next: T = await response.json()
        if (!controller.signal.aborted) {
          setData(next)
          setError(false)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error('Public price update failed', path, err)
          setError(true)
          clearTimeout(retryTimer)
          retryTimer = window.setTimeout(() => void load(), 60000)
        }
      }
    }
    void load()
    const refresh = () => {
      if (!document.hidden) void load()
    }
    const id = window.setInterval(refresh, interval)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      clearTimeout(retryTimer)
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [path, interval, attempt, enabled])
  return {
    data,
    error,
    reload: () => {
      setError(false)
      retry((n) => n + 1)
    },
  }
}

const pages = [
  { name: 'Prices', icon: Zap },
  { name: 'My usage', icon: Gauge },
  { name: 'How it works', icon: BookOpen },
]
export default function App() {
  const [page, setPage] = useState(0)
  const [now, tick] = useState(Date.now)
  const [settings, setSettings] = useState(loadSettings)
  const [storageError, setStorageError] = useState(false)
  const [mode, select] = useState<PriceMode>('spot')
  setLang(settings.lang ?? 'en')
  const eloverblik = useEloverblik()
  const { link } = eloverblik
  const prices = useData<Market>('/api/prices', 300000)
  const grids = useData<Grid[]>('/api/grids', 86400000, page === 2)
  const vat = settings.vat !== false
  const markup = settings.markup ?? 0
  const supplier = useMemo(
    () => ({ markup, monthly: settings.monthly ?? 0 }),
    [markup, settings.monthly],
  )
  const meterArea = link?.meter.area ?? settings.area
  const meterPricing: Pricing | undefined = link?.tariffs.length
    ? {
        mode: 'meter',
        meter: {
          area: meterArea,
          supplier: link.supplier,
          markup,
          tariffs: link.tariffs,
        },
      }
    : undefined
  const history = useData<Slot[]>(`/api/history/${meterArea}`, 6 * 3600000, !!link)
  const area = mode === 'meter' && link ? meterArea : settings.area
  const pricing: Pricing | undefined = mode === 'spot' ? { mode, vat } : meterPricing
  const raw = prices.data?.[area] ?? []
  const slots = raw.flatMap((s) => {
    const calculated = pricing && priceSlot(s, pricing)
    return calculated ? [calculated] : []
  })
  const change = (v: Partial<Preferences>) => setSettings((s) => ({ ...s, ...v }))
  const go = (i: number) => {
    setPage(i)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const update = () => tick(Date.now())
    const id = setInterval(update, 10000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = settings.dark ? 'dark' : 'light'
    try {
      localStorage.setItem(key, JSON.stringify(settings))
    } catch {
      setStorageError(true)
    }
  }, [settings])

  const ready = slots.some((s) => day(s.time) === day(now))
  const yearKwh = link
    ? link.hourly.filter((r) => r.time > now - 365 * 86400000).reduce((sum, r) => sum + r.kwh, 0)
    : undefined
  const date = dateText(now, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const sidebar = (
    <aside className="usage-side">
      <ConnectionCard eloverblik={eloverblik} privacy={() => go(3)} />
      <SupplierCard
        markup={markup}
        monthly={settings.monthly ?? 0}
        fixedGrid={link?.fixed}
        yearKwh={yearKwh}
        change={(v) => change(v)}
      />
      <small className="side-note">
        {t(
          'Estimates, not your bill. Past months use today’s tariffs (Eloverblik only shares current ones) and the historic spot price of every hour.',
        )}
      </small>
    </aside>
  )

  return (
    <>
      <header>
        <div className="top">
          <button className="logo" onClick={() => go(0)}>
            <img src="/stromplus.svg" alt="" />
            <strong className="wordmark">
              Strøm<b>Plus</b>
            </strong>
          </button>
          <nav aria-label="Main">
            {pages.map(({ name, icon: Icon }, i) => (
              <button key={name} aria-pressed={page === i} onClick={() => go(i)}>
                <Icon />
                {t(name)}
              </button>
            ))}
          </nav>
          <div className="tools">
            {link && (
              <button className="sync-pill" onClick={() => go(1)} title="Eloverblik connected">
                <i /> {t('Synced {time}', { time: clock(link.synced) })}
              </button>
            )}
            <select
              className="area"
              aria-label={t('Electricity price area')}
              value={area}
              disabled={mode === 'meter' && !!link}
              onChange={(e) => change({ area: e.target.value === 'DK1' ? 'DK1' : 'DK2' })}
            >
              <option value="DK1">{t('DK1 · West')}</option>
              <option value="DK2">{t('DK2 · East')}</option>
            </select>
            <div className="lang" role="group" aria-label="Language / Sprog">
              {(['en', 'da'] as const).map((l) => (
                <button
                  key={l}
                  aria-pressed={(settings.lang ?? 'en') === l}
                  onClick={() => change({ lang: l })}
                >
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              className="icon"
              aria-label={t('Toggle dark mode')}
              aria-pressed={settings.dark}
              onClick={() => change({ dark: !settings.dark })}
            >
              {settings.dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </div>
      </header>
      <main>
        {storageError && (
          <p className="warning" role="alert">
            {t("Browser storage unavailable. Preferences won't persist.")}
          </p>
        )}
        {prices.error && (
          <button className="warning" onClick={prices.reload}>
            {t('Electricity update failed. Retry')} <RefreshCw size={14} />
          </button>
        )}
        <div hidden={page !== 0}>
          <div className="price-head">
            <div>
              <span className="eyebrow">{date}</span>
              <h1>{t('Electricity prices')}</h1>
            </div>
            <PriceTabs mode={mode} select={select} />
          </div>
          <section role="tabpanel" id="price-view" aria-labelledby={'tab-' + mode}>
            {mode === 'spot' ? (
              <SpotOptions vat={vat} toggle={() => change({ vat: !vat })} explain={() => go(2)} />
            ) : link ? (
              <ConnectionStrip eloverblik={eloverblik} manage={() => go(1)} />
            ) : (
              <ConnectPanel eloverblik={eloverblik} privacy={() => go(3)} />
            )}
            {mode === 'meter' && link && !meterPricing && (
              <p className="warning" role="status">
                {t(
                  'Eloverblik didn’t return tariffs for this meter, so we can’t show your price. Try Sync.',
                )}
              </p>
            )}
            {!prices.data && !prices.error && (
              <p role="status" className="loading">
                {t('Loading electricity prices…')}
              </p>
            )}
            {page === 0 && ready && pricing && (
              <Electricity key={mode + area} slots={slots} now={now} area={area} explain={() => go(2)} />
            )}
          </section>
        </div>
        <div hidden={page !== 1}>
          <div className="price-head">
            <div>
              <span className="eyebrow">{t('Eloverblik · MitID')}</span>
              <h1>{t('My electricity')}</h1>
            </div>
          </div>
          {link ? (
            <>
              <div className="usage-strip">
                <ConnectionStrip eloverblik={eloverblik} manage={() => go(1)} />
              </div>
              <div className="usage-layout">
                <UsageDashboard
                  link={link}
                  history={history.data}
                  area={meterArea}
                  supplier={supplier}
                />
                {sidebar}
              </div>
            </>
          ) : (
            <ConnectPanel eloverblik={eloverblik} privacy={() => go(3)} />
          )}
        </div>
        <div hidden={page !== 2}>
          {page === 2 && (
            <Explainer
              market={prices.data}
              grids={grids.data}
              area={settings.area}
              now={now}
              gridId={settings.gridId ?? ''}
              setGridId={(id) => change({ gridId: id })}
            />
          )}
        </div>
        <div hidden={page !== 3}>{page === 3 && <Privacy back={() => go(0)} />}</div>
        <footer>
          <span>
            <button className="text-link" onClick={() => go(3)}>
              {tx('Privacy & GDPR · no cookies', 'Privatliv og GDPR · ingen cookies')}
            </button>{' '}
            · {t('Danish time')} · {area}
          </span>
          <span className="source">
            <Database size={14} />
            {tx('Source:', 'Kilde:')}{' '}
            <a href="https://www.energidataservice.dk/" target="_blank" rel="noreferrer">
              Energinet (www.energidataservice.dk)
            </a>
            {page === 1 && (
              <>
                {' · '}
                <a href="https://eloverblik.dk/" target="_blank" rel="noreferrer">
                  Eloverblik
                </a>
                {tx(' (your consumption)', ' (dit forbrug)')}
              </>
            )}
          </span>
        </footer>
      </main>
    </>
  )
}
