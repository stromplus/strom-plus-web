export type Lang = 'en' | 'da'
let current: Lang = 'en'
export const lang = () => current
export const setLang = (l: Lang) => {
  current = l
  document.documentElement.lang = l
}
export const locale = () => (current === 'da' ? 'da-DK' : 'en-GB')

// English text is the key; Danish falls back to English when missing. {name} placeholders are filled in.
export function t(text: string, vars?: Record<string, string | number>) {
  let out = current === 'da' ? (da[text] ?? text) : text
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
  return out
}

export function num(n: number, digits = 2) {
  return n.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

const formats = new Map<string, Intl.DateTimeFormat>()
export function dateText(ms: number, options: Intl.DateTimeFormatOptions) {
  const key = locale() + JSON.stringify(options)
  let f = formats.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Copenhagen', ...options })
    formats.set(key, f)
  }
  return f.format(ms)
}

const da: Record<string, string> = {
  // header & navigation
  Prices: 'Priser',
  'My usage': 'Mit forbrug',
  'How it works': 'Sådan virker det',
  'Synced {time}': 'Synkroniseret {time}',
  'Toggle dark mode': 'Skift mørk tilstand',
  'Electricity price area': 'Prisområde',
  'DK1 · West': 'DK1 · Vest',
  'DK2 · East': 'DK2 · Øst',
  'Electricity prices': 'Elpriser',
  'My electricity': 'Mit elforbrug',
  'Loading electricity prices…': 'Henter elpriser…',
  'Electricity update failed. Retry': 'Kunne ikke hente elpriser. Prøv igen',
  "Browser storage unavailable. Preferences won't persist.":
    'Browserens lager er utilgængeligt. Indstillinger gemmes ikke.',
  'Source:': 'Kilde:',
  'Danish time': 'dansk tid',
  'Eloverblik didn’t return tariffs for this meter, so we can’t show your price. Try Sync.':
    'Eloverblik sendte ingen tariffer for denne måler, så vi kan ikke vise din pris. Prøv at synkronisere.',
  'Estimates, not your bill. Past months use today’s tariffs (Eloverblik only shares current ones) and the historic spot price of every hour.':
    'Skøn, ikke din regning. Tidligere måneder bruger dagens tariffer (Eloverblik deler kun de aktuelle) og den historiske spotpris for hver time.',

  // price tabs & spot
  'Spot price': 'Spotpris',
  'My price · MitID': 'Min pris · MitID',
  'Market price, no login': 'Markedspris, uden login',
  'Your meter’s real tariffs': 'Din målers rigtige tariffer',
  'Price calculation': 'Prisberegning',
  'Market price including 25% VAT': 'Markedspris inkl. 25 % moms',
  'Wholesale price before VAT': 'Engrospris før moms',
  'Not your full price: grid tariff, Energinet, electricity tax and supplier markup come on top.':
    'Ikke din fulde pris: nettarif, Energinet, elafgift og elselskabets tillæg kommer oveni.',
  'See how it adds up': 'Se hvordan prisen opstår',
  'Include VAT': 'Med moms',

  // clock & chart
  Today: 'I dag',
  Tomorrow: 'I morgen',
  Now: 'Nu',
  'Back to now': 'Tilbage til nu',
  Earlier: 'Tidligere',
  Later: 'Senere',
  'No price': 'Ingen pris',
  'kr/kWh': 'kr/kWh',
  'Best time': 'Bedste tid',
  'next 12 h': 'næste 12 t',
  Avoid: 'Undgå',
  'Drag or use arrow keys. Longer rays cost more.':
    'Træk eller brug piletasterne. Længere streger koster mere.',
  'Price clock for the day, noon at the top. Use arrows to inspect quarters.':
    'Prisur for dagen, middag øverst. Brug piletasterne for at se kvarterer.',
  'Prices not published yet. Tomorrow’s usually arrive about 13:00.':
    'Priserne er ikke offentliggjort endnu. Morgendagens kommer normalt omkring kl. 13.',
  'Waiting for published prices. Tomorrow’s usually arrive about 13:00.':
    'Venter på priser. Morgendagens kommer normalt omkring kl. 13.',
  'Daily prices': 'Dagens priser',
  avg: 'gns.',
  '1h': '1 t',
  earlier: 'tidligere',
  Breakdown: 'Prisopdeling',
  'Spot · excl. VAT': 'Spot · ekskl. moms',
  'Grid tariff · excl. VAT': 'Nettarif · ekskl. moms',
  'System & electricity tax · excl. VAT': 'System- og elafgift · ekskl. moms',
  'VAT (25%)': 'Moms (25 %)',
  'Supplier markup · incl. VAT': 'Elselskabets tillæg · inkl. moms',
  'Total estimated': 'Anslået i alt',
  'Market price': 'Markedspris',
  'Low load': 'Lavlast',
  'High load': 'Højlast',
  'Peak load': 'Spidslast',
  'Grid tariff, Energinet, tax and supplier markup are not included. Connect MitID for your full price.':
    'Nettarif, Energinet, afgift og tillæg er ikke med. Forbind med MitID for at se din fulde pris.',
  'The spot price is negative here. It lowers your total.':
    'Spotprisen er negativ her. Den sænker din samlede pris.',
  'New to these terms?': 'Ny i disse begreber?',
  'See how your price is built': 'Se hvordan din pris er bygget op',

  // connection
  Connected: 'Forbundet',
  'Sync now': 'Synkroniser nu',
  'See your consumption & costs': 'Se dit forbrug og dine udgifter',
  'Connected to Eloverblik': 'Forbundet til Eloverblik',
  'Your meter': 'Din måler',
  'Meter ••••{id}': 'Måler ••••{id}',
  Supplier: 'Elselskab',
  'Grid company': 'Netselskab',
  'Price area': 'Prisområde',
  'Last sync': 'Seneste synk.',
  Sync: 'Synk.',
  Disconnect: 'Afbryd',
  'Partly synced: {list}.': 'Delvist synkroniseret: {list}.',
  'Your supplier’s add-on': 'Dit elselskabs tillæg',
  'Spot contracts add a small charge per kWh (tillæg) and usually a monthly fee. Eloverblik doesn’t share these, so copy them from your bill or your supplier’s price page. Not sure? Leave 0.':
    'Spotaftaler lægger et lille tillæg på hver kWh og ofte et månedligt abonnement. Eloverblik deler ikke disse, så find dem på din regning eller elselskabets prisside. I tvivl? Lad det stå på 0.',
  'Add-on per kWh, incl. VAT': 'Tillæg pr. kWh, inkl. moms',
  'Supplier subscription': 'Abonnement hos elselskab',
  'kr/month': 'kr/md.',
  'Grid subscription from Eloverblik: {kr} kr/month incl. VAT (added automatically).':
    'Netabonnement fra Eloverblik: {kr} kr/md. inkl. moms (lægges automatisk til).',
  'Secure · your data stays in this browser': 'Sikkert · dine data bliver i denne browser',
  'Connect your meter in 3 steps': 'Forbind din måler i 3 trin',
  'You log in with MitID on Energinet’s own website, then copy a key (a “token”) back here. It takes about two minutes, once a year.':
    'Du logger ind med MitID på Energinets egen side og kopierer en nøgle (et “token”) hertil. Det tager cirka to minutter én gang om året.',
  'Log in to Eloverblik with MitID': 'Log ind på Eloverblik med MitID',
  Choose: 'Vælg',
  'Log på som privat': 'Log på som privat',
  'and approve in your MitID app.': 'og godkend i din MitID-app.',
  'Open Eloverblik': 'Åbn Eloverblik',
  'Create a token': 'Opret et token',
  'Open the menu': 'Åbn menuen',
  'or Datadeling': 'eller Datadeling',
  Press: 'Tryk',
  'Name it': 'Kald det',
  'and confirm': 'og bekræft',
  'Come back here': 'Kom tilbage hertil',
  'Waiting for your token. When you return with it copied, we connect automatically (your browser may ask to allow clipboard access).':
    'Venter på dit token. Når du vender tilbage med det kopieret, forbinder vi automatisk (din browser kan spørge om adgang til udklipsholderen).',
  Paste: 'Indsæt',
  'Eloverblik token': 'Eloverblik-token',
  'Stay connected until I close this tab': 'Forbliv forbundet, til jeg lukker fanen',
  'Connect and sync': 'Forbind og synkroniser',
  'Personal meter access needs a secure (HTTPS) connection.':
    'Adgang til din måler kræver en sikker (HTTPS) forbindelse.',
  'Why can’t MitID connect automatically?': 'Hvorfor kan MitID ikke forbinde automatisk?',
  'Syncing with Eloverblik': 'Synkroniserer med Eloverblik',
  'Which address is yours?': 'Hvilken adresse er din?',
  'Token accepted by Eloverblik': 'Token godkendt af Eloverblik',
  'Electricity meter found': 'Elmåler fundet',
  'Supplier and grid company': 'Elselskab og netselskab',
  'Your grid tariffs': 'Dine nettariffer',
  'Monthly consumption · 13 months': 'Månedligt forbrug · 13 måneder',
  'Hourly consumption · 13 months': 'Timeforbrug · 13 måneder',
  'Not reported': 'Ikke oplyst',

  'Only companies registered with Energinet as a third party can send you straight to MitID and receive your data via a consent screen. That needs a CVR number and an agreement. For a personal app, Energinet’s official route is the token you create yourself. It reads your consumption, meter details and tariffs. It can’t change anything, and you can delete it in Eloverblik at any time.':
    'Kun virksomheder, der er registreret hos Energinet som tredjepart, kan sende dig direkte til MitID og modtage dine data via en samtykkeside. Det kræver et CVR-nummer og en aftale. For en personlig app er Energinets officielle vej det token, du selv opretter. Det kan læse dit forbrug, dine målerdata og tariffer. Det kan ikke ændre noget, og du kan slette det i Eloverblik når som helst.',
  'We never see your MitID login. The token goes only from this browser to api.eloverblik.dk. It is not saved unless you tick “Stay connected”, and then only until you close the tab.':
    'Vi ser aldrig dit MitID-login. Tokenet sendes kun fra denne browser til api.eloverblik.dk. Det gemmes ikke, medmindre du vælger “Forbliv forbundet”, og så kun indtil du lukker fanen.',
  'Could not reach Eloverblik. Check your connection and try again.':
    'Kunne ikke nå Eloverblik. Tjek din forbindelse og prøv igen.',

  // usage
  'Last {n} months': 'Seneste {n} måneder',
  'All years': 'Alle år',
  'Show all': 'Vis alle',
  'at cheap hours · avg': 'i billige timer · gns.',
  'Pricing your hours with historic spot prices…': 'Prissætter dine timer med historiske spotpriser…',
  'No hourly prices for this period yet.': 'Ingen timepriser for denne periode endnu.',
  Cheap: 'Billig',
  Normal: 'Normal',
  Expensive: 'Dyr',
  'Each hour compared with the rest of its own day': 'Hver time sammenlignet med resten af samme dag',
  'By month': 'Pr. måned',
  'By year': 'Pr. år',
  Months: 'Måneder',
  Years: 'År',
  'Grey = fixed fees.': 'Grå = faste gebyrer.',
  'Tap a bar to see that month.': 'Tryk på en søjle for at se måneden.',
  'Tap a bar to see that year.': 'Tryk på en søjle for at se året.',
  'so far': 'indtil nu',
  'Eloverblik returned no consumption for this meter yet.':
    'Eloverblik har endnu ikke sendt forbrug for denne måler.',
  'Where the money went': 'Hvor pengene gik hen',
  Electricity: 'Strøm',
  'spot price incl. VAT': 'spotpris inkl. moms',
  'Grid & tax': 'Net og afgifter',
  'tariffs, Energinet, elafgift': 'tariffer, Energinet, elafgift',
  'Supplier add-on': 'Elselskabets tillæg',
  'tillæg per kWh': 'tillæg pr. kWh',
  'Fixed fees': 'Faste gebyrer',
  subscriptions: 'abonnementer',
  'Total with fixed fees': 'I alt med faste gebyrer',
  '{kwh} had no matching spot prices and isn’t costed.':
    '{kwh} havde ingen spotpris og er ikke prissat.',
  'Month by month': 'Måned for måned',
  'Year by year': 'År for år',
  Month: 'Måned',
  Year: 'År',
  Used: 'Forbrug',
  Cost: 'Pris',
  'Avg price': 'Gns. pris',
  'Your typical day': 'Din typiske dag',
  'last 30 days': 'seneste 30 dage',
  'Most of your use is around': 'Du bruger mest strøm omkring kl.',
  'falls in the 17–21 peak, when grid tariffs are highest.':
    'ligger i spidslasten 17–21, hvor nettariffen er højest.',
  'Moving laundry, dishwasher or charging to the night helps most.':
    'Flyt vask, opvask eller opladning til natten – det hjælper mest.',
  'Nice: you already avoid most of it.': 'Flot: du undgår allerede det meste.',
  'Eloverblik · MitID': 'Eloverblik · MitID',

  // guide
  Guide: 'Guide',
  'How electricity prices work in Denmark': 'Sådan fungerer elpriser i Danmark',
  'Where every krone of your kWh goes, who sets it, and why the time of day matters.':
    'Hvor hver krone af din kWh går hen, hvem der bestemmer den, og hvorfor tidspunktet betyder noget.',
}

// Inline pair for long guide text that only appears once.
export const tx = (en: string, daText: string) => (current === 'da' ? daText : en)
