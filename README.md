<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-wordmark-dark.png">
    <img src="docs/logo-wordmark.png" alt="StrømPlus" width="300">
  </picture>
</p>

<p align="center">
  <strong>Danish electricity prices, what one kWh really costs, and your own usage, in the browser.</strong><br>
  The web version of <a href="https://stromplus.dk">StrømPlus</a>, next to the <a href="https://github.com/stromplus/strom-plus">iOS</a> and <a href="https://github.com/stromplus/strom-plus-android">Android</a> apps.
</p>

<p align="center">
  <a href="https://github.com/stromplus/strom-plus-web/actions/workflows/ci.yml"><img src="https://github.com/stromplus/strom-plus-web/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/cookies-none-success" alt="No cookies">
  <img src="https://img.shields.io/badge/languages-English%20%7C%20Dansk-informational" alt="English and Danish">
</p>

<p align="center">
  <a href="https://d1sbjnlykaqs2l.cloudfront.net"><b>Open the live app</b></a> ·
  <a href="#getting-started">Run it locally</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#contributing">Contribute</a>
</p>

<p align="center">
  <img src="docs/screenshots/prices.jpg" alt="Prices page with the price clock and daily chart" width="860">
</p>

## Features

| Feature | What you get |
|---|---|
| **Price clock** | Today's and tomorrow's spot price as a 24-hour clock. Each ray is one quarter-hour; longer and redder rays cost more. Shows the best time in the next 12 hours and the hours to avoid. |
| **Daily chart** | Hour or 15-minute bars with a per-slot breakdown of spot price and VAT. |
| **My price · MitID** | Connect your meter through Eloverblik to see your real price per hour: spot, your grid company's tariff, Energinet, electricity tax, VAT and your supplier's add-on. |
| **My usage** | Monthly and yearly usage in kWh and kr, the split between cheap, normal and expensive hours, where the money went, and your typical day. |
| **How it works** | A guide to Danish electricity prices: DK1 and DK2, who sets each part of the price, grid tariff by hour, and how to read your bill line by line. |
| **Privacy first** | No account, no cookies, no tracking. Your Eloverblik token and meter data never leave your browser. |

Works on phones, tablets and desktops, in light and dark mode, in English and Danish.

<table>
  <tr>
    <td width="62%"><img src="docs/screenshots/usage.jpg" alt="Connect your meter with MitID and Eloverblik"></td>
    <td><img src="docs/screenshots/mobile.jpg" alt="StrømPlus on a phone"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/now.jpg" alt="What one kWh costs right now, part by part"></td>
    <td><img src="docs/screenshots/guide.jpg" alt="Guide: how electricity prices work in Denmark"></td>
  </tr>
</table>

## Getting started

You need [Node.js](https://nodejs.org/) 22.18 or newer and npm. Nothing else: no database, cloud account or API key.

```sh
git clone https://github.com/stromplus/strom-plus-web.git
cd strom-plus-web
npm ci
npm run dev
```

Open <http://127.0.0.1:5176>. The dev server serves the app and a small local `/api` that fetches live prices from Energinet, so you see real data straight away.

To try **My usage**, you need your own Eloverblik token (the app explains how). It is optional; everything else works without it.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload on port 5176 (fails rather than switching port if it's busy) |
| `npm test` | Unit tests for price and usage calculations (Node's built-in test runner, offline) |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm run preview` | Serves the build, with the local `/api` |
| `npm run build:lambda` | Bundles the price job (`server/lambda.ts`) into `build/lambda/handler.mjs` |
| `npm run format` | Formats the code with Prettier |

Before opening a pull request, run `npm test && npm run build`. CI runs the same checks.

## How it works

<p align="center">
  <img src="docs/how-it-works.svg" alt="Energinet data is fetched by a timed AWS Lambda job and published as static JSON on S3 and CloudFront. The React app in your browser loads it, and talks to Eloverblik directly with your token." width="860">
</p>

- **Public prices** are fetched by a small scheduled job and published as static JSON files, so the site needs no running server and loads fast. Locally, `vite.config.ts` serves the same endpoints from `server/feeds.ts`.
- **Your data** goes straight from your browser to Eloverblik. It never passes through our server.
- **All calculations** (tariff per hour, taxes, VAT, usage costs) happen in the browser in `src/pricing.ts` and `src/usage.ts`.

### Data sources

| Data | Source | Refresh |
|---|---|---|
| Spot prices (DK1, DK2) | Energinet [DayAheadPrices](https://api.energidataservice.dk/meta/dataset/DayAheadPrices) | Every 10 minutes; tomorrow's prices around 13:00 |
| Price history (400 days) | Energinet DayAheadPrices | Every 6 hours |
| Grid tariffs | Energinet [DatahubPricelist](https://api.energidataservice.dk/meta/dataset/DatahubPricelist) | Daily |
| Energinet tariffs, electricity tax | Energinet and [Skattestyrelsen](https://skat.dk/) (rates for 2026 and 2027 in the code) | When the rates change |
| Your meter, tariffs and usage | [Eloverblik Customer API](https://api.eloverblik.dk/customerapi/index.html), with your token | When you sync |

Prices are estimates for spot-based contracts, not invoices. Monthly subscriptions are shown separately. Eloverblik only returns today's tariffs, so past costs use today's tariffs.

### Why a token instead of a MitID login?

Only companies registered with Energinet can offer a direct MitID login. The official personal route is used instead: you log in to [eloverblik.dk](https://eloverblik.dk) with MitID, create a token under *Datadeling*, and paste it into the app. The token is kept in memory only, or in `sessionStorage` until the tab closes if you tick *Stay connected*. You can delete it in Eloverblik at any time.

### Tech stack

[React 19](https://react.dev/) and [TypeScript](https://www.typescriptlang.org/), built with [Vite](https://vite.dev/). Icons from [Lucide](https://lucide.dev/). No UI framework, state library or charting library: the clock and charts are plain SVG. Tests use Node's built-in test runner. The price job runs on Node 22 in AWS Lambda.

## Project structure

```
src/
  App.tsx          layout, navigation, settings
  Prices.tsx       price clock, daily chart and breakdown
  Connect.tsx      Eloverblik connection and sync
  Usage.tsx        usage dashboard
  Explainer.tsx    "How it works" guide
  Bill.tsx         how to read your bill
  Privacy.tsx      privacy and GDPR page
  pricing.ts       price model: tariffs, taxes, VAT
  usage.ts         usage and cost calculations
  eloverblik.ts    Eloverblik API client
  i18n.ts          English and Danish text
server/
  feeds.ts         fetches public Energinet data
  lambda.ts        scheduled job that publishes /api/*.json
tests/             unit tests
public/            icons, manifest and guide images
```

## Privacy

No cookies, analytics or trackers. The Eloverblik token is sent only to `api.eloverblik.dk`, directly from the browser. Meter data stays in memory, and preferences are saved in `localStorage`. The only server-side code fetches public Energinet data. The in-app **Privacy & data** page says the same in English and Danish; keep it in sync with the code.

## Deployment

The site is static (`dist/`) plus the scheduled price job. The live site runs on AWS: S3 and CloudFront for the site, and a Lambda that writes the `/api` files. It costs a few kroner a month. The infrastructure code is kept privately by the maintainers. Any static host works if something publishes the same `/api/*.json` files.

## Roadmap

- [ ] Serve the app on a Danish domain next to [stromplus.dk](https://stromplus.dk)
- [ ] Public EV charging: nearby stations on a map with prices in kr/kWh
- [ ] Install as an app on the phone (PWA, offline prices)
- [ ] Shared price test cases with the iOS and Android apps

Ideas are welcome. Open an issue.

## Contributing

Contributions are welcome, from Danish text fixes to new features. Read [CONTRIBUTING](https://github.com/stromplus/.github/blob/main/CONTRIBUTING.md) and the [code of conduct](https://github.com/stromplus/.github/blob/main/CODE_OF_CONDUCT.md). Report security problems privately, as described in [SECURITY](https://github.com/stromplus/.github/blob/main/SECURITY.md).

## Licence and credits

[MIT](LICENSE). The licence covers the code, not the StrømPlus name or logo.

Price calculations and the clock design are adapted from [Strøm+](https://github.com/majidkabir/strom-plus) by Majid Ghafouri, MIT ([notice](STROM-PLUS-LICENSE)). Prices from [Energinet](https://www.energidataservice.dk/); consumption from [Eloverblik](https://eloverblik.dk/). The guide's photos are AI-generated illustrations.
