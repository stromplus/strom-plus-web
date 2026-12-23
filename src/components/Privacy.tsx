import {
  ArrowLeft,
  Check,
  Database,
  Fingerprint,
  HardDrive,
  KeyRound,
  Scale,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { tx } from '../lib/i18n.ts'

// Plain-language privacy notice. Facts must match the code: token in memory/sessionStorage only,
// settings in localStorage, Eloverblik called directly from the browser, no cookies or analytics.
export function Privacy({ back }: { back: () => void }) {
  const rows = [
    {
      icon: KeyRound,
      what: tx('Your Eloverblik token', 'Dit Eloverblik-token'),
      where: tx(
        'This tab only (session storage if you tick “Stay connected”). Sent only to Eloverblik.',
        'Kun denne fane (sessionslager, hvis du vælger “Forbliv forbundet”). Sendes kun til Eloverblik.',
      ),
      kept: tx('Until you disconnect or close the tab', 'Indtil du afbryder eller lukker fanen'),
    },
    {
      icon: HardDrive,
      what: tx('Your meter data', 'Dine målerdata'),
      where: tx(
        'Address, consumption and tariffs, in this tab’s memory while you look at them.',
        'Adresse, forbrug og tariffer i fanens hukommelse, mens du ser dem.',
      ),
      kept: tx('Until you reload or close the tab', 'Indtil du genindlæser eller lukker fanen'),
    },
    {
      icon: HardDrive,
      what: tx('Your preferences', 'Dine indstillinger'),
      where: tx(
        'Price area, theme, language and supplier fees, in this browser’s local storage.',
        'Prisområde, tema, sprog og elselskabets gebyrer i browserens lokale lager.',
      ),
      kept: tx('Until you clear your browser data', 'Indtil du sletter dine browserdata'),
    },
  ]
  return (
    <div className="page privacy">
      <button className="basis-link" onClick={back}>
        <ArrowLeft size={16} /> {tx('Back', 'Tilbage')}
      </button>
      <div className="page-head">
        <div>
          <span className="eyebrow">
            <ShieldCheck size={13} /> {tx('Privacy & GDPR', 'Privatliv og GDPR')}
          </span>
          <h1>{tx('Your data stays in your browser', 'Dine data bliver i din browser')}</h1>
          <p>
            {tx(
              'We never receive your MitID login, your Eloverblik token or your meter data.',
              'Vi modtager aldrig dit MitID-login, dit Eloverblik-token eller dine målerdata.',
            )}
          </p>
        </div>
      </div>
      <section className="panel gdpr-summary">
        <ul className="gdpr-checks">
          {checks().map((c) => (
            <li key={c.title} style={{ animationDelay: `${c.i * 80}ms` }}>
              <span className="tick-badge">
                <Check size={16} />
              </span>
              <span>
                <b>{c.title}</b>
                <small>{c.text}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel data-sources">
        <h2>
          <Database /> {tx('Where our data comes from', 'Hvor vores data kommer fra')}
        </h2>
        <div className="source-cards">
          <a
            className="source-card"
            href="https://www.energidataservice.dk/"
            target="_blank"
            rel="noreferrer"
          >
            <span className="source-icon prices">
              <Server size={20} />
            </span>
            <span>
              <small>{tx('Prices and tariffs', 'Priser og tariffer')}</small>
              <b>Energinet (www.energidataservice.dk)</b>
              <span>
                {tx(
                  'Public data: spot prices, grid companies’ tariffs and Energinet’s tariffs. Our server fetches it and shows the same to every visitor. No personal data.',
                  'Offentlige data: spotpriser, netselskabernes tariffer og Energinets tariffer. Vores server henter dem og viser det samme til alle besøgende. Ingen persondata.',
                )}
              </span>
            </span>
          </a>
          <a className="source-card" href="https://eloverblik.dk/" target="_blank" rel="noreferrer">
            <span className="source-icon usage">
              <Fingerprint size={20} />
            </span>
            <span>
              <small>{tx('Your consumption', 'Dit forbrug')}</small>
              <b>Eloverblik (eloverblik.dk)</b>
              <span>
                {tx(
                  'Energinet’s service for your own meter data. Only when you connect with your token, and fetched by your browser directly from Eloverblik. It never passes through our server.',
                  'Energinets tjeneste til dine egne målerdata. Kun når du forbinder med dit token, og hentet af din browser direkte fra Eloverblik. Det går aldrig gennem vores server.',
                )}
              </span>
            </span>
          </a>
        </div>
        <small>
          {tx(
            'Electricity tax rates: Skattestyrelsen (skat.dk). Prices and costs on this site are estimates, not your bill.',
            'Satser for elafgift: Skattestyrelsen (skat.dk). Priser og udgifter på siden er skøn, ikke din regning.',
          )}
        </small>
      </section>
      <section className="panel privacy-table">
        <div className="privacy-head">
          <span>{tx('What we keep in your browser', 'Hvad vi gemmer i din browser')}</span>
          <span>{tx('Where', 'Hvor')}</span>
          <span>{tx('How long', 'Hvor længe')}</span>
        </div>
        {rows.map((r) => (
          <div key={r.what} className="privacy-row">
            <span>
              <r.icon size={18} /> <b>{r.what}</b>
            </span>
            <span>{r.where}</span>
            <span>{r.kept}</span>
          </div>
        ))}
      </section>
      <div className="privacy-cards">
        <section className="panel">
          <h2>
            <Trash2 /> {tx('Remove everything', 'Slet alt')}
          </h2>
          <ul>
            <li>{tx('Press Disconnect, or close the tab.', 'Tryk Afbryd, eller luk fanen.')}</li>
            <li>
              {tx(
                'Clear this site’s data in your browser to remove your preferences.',
                'Slet sidens data i browseren for at fjerne dine indstillinger.',
              )}
            </li>
            <li>
              {tx(
                'Delete the token in Eloverblik (☰ → API-adgang). It then stops working everywhere.',
                'Slet tokenet i Eloverblik (☰ → API-adgang). Så holder det op med at virke overalt.',
              )}
            </li>
          </ul>
        </section>
        <section className="panel">
          <h2>
            <Scale /> {tx('Your rights and contact', 'Dine rettigheder og kontakt')}
          </h2>
          <p>
            {tx(
              'Your token and meter data never reach us, so we hold no personal data about you to look up, correct or delete. Our hosting provider handles standard request data such as IP addresses to deliver the site; we don’t use it to identify you.',
              'Dit token og dine målerdata når aldrig os, så vi har ingen persondata om dig at slå op, rette eller slette. Vores hostingudbyder behandler almindelige forespørgselsdata som IP-adresser for at levere siden; vi bruger dem ikke til at identificere dig.',
            )}
          </p>
          <p>
            {tx('Questions or complaints: write via', 'Spørgsmål eller klager: skriv via')}{' '}
            <a href="https://github.com/majidkabir/strom-plus/issues" target="_blank" rel="noreferrer">
              GitHub
            </a>{' '}
            {tx('(see', '(se')}{' '}
            <a href="https://stromplus.dk/" target="_blank" rel="noreferrer">
              stromplus.dk
            </a>
            ).
          </p>
        </section>
      </div>
    </div>
  )
}

export function TokenNote({ privacy }: { privacy: () => void }) {
  return (
    <p className="token-note">
      <ShieldCheck size={15} />
      <span>
        {tx(
          'Your token stays in this browser and goes only to Energinet. It is never sent to or stored on our server. No cookies.',
          'Dit token bliver i denne browser og sendes kun til Energinet. Det sendes aldrig til eller gemmes på vores server. Ingen cookies.',
        )}{' '}
        <button className="text-link" type="button" onClick={privacy}>
          {tx('Privacy & data', 'Privatliv og data')}
        </button>
      </span>
    </p>
  )
}

const checks = () =>
  [
    [
      tx('We never store your token', 'Vi gemmer aldrig dit token'),
      tx(
        'It lives in your browser tab and is sent only to Energinet.',
        'Det ligger i din browserfane og sendes kun til Energinet.',
      ),
    ],
    [
      tx('We never see your meter data', 'Vi ser aldrig dine målerdata'),
      tx(
        'Consumption, address and tariffs go from Eloverblik straight to your screen.',
        'Forbrug, adresse og tariffer går fra Eloverblik direkte til din skærm.',
      ),
    ],
    [
      tx('No accounts, no database', 'Ingen konti, ingen database'),
      tx(
        'There is nothing to sign up for and no user data to leak.',
        'Der er intet at oprette og ingen brugerdata, der kan lække.',
      ),
    ],
    [
      tx('No cookies, no tracking', 'Ingen cookies, ingen sporing'),
      tx(
        'No analytics, ads or third-party scripts. No cookie banner needed.',
        'Ingen statistik, annoncer eller tredjepartsscripts. Intet cookiebanner nødvendigt.',
      ),
    ],
    [
      tx('No access logs', 'Ingen adgangslogs'),
      tx(
        'We don’t keep logs of who visits or what they look at.',
        'Vi gemmer ikke logs over, hvem der besøger siden, eller hvad de ser.',
      ),
    ],
    [
      tx('Hosted in the EU, locked down', 'Hostet i EU og låst ned'),
      tx(
        'Files and price jobs run in Stockholm. The page may only talk to itself and Eloverblik.',
        'Filer og prisjobs kører i Stockholm. Siden må kun tale med sig selv og Eloverblik.',
      ),
    ],
  ].map(([title, text], i) => ({ title: title!, text: text!, i }))
