# Bloom Market Data

Every NSE company, grouped by Bank Nifty, Nifty 50 and Sensex, with prices and charts from files you load.

It is one of the independent Bloom functions. It works alone, has no dependencies, and runs in any current browser and in Node 22.13 or newer.

## Use it

**In a browser.** Open `index.html` from any web host, including GitHub Pages. It starts with the list of real companies and no prices, because no free licence allows publishing them. Add `?sample` to the address to see invented companies with prices. Records you add stay in that browser. On a phone, choose "Add to Home Screen" to keep it as an app. After the first visit it also opens without a connection.

**As a service**, when several devices should share the same data:

```sh
npm start
```

This starts a sample workspace at http://127.0.0.1:8301/ and prints a key for this run. For real data, choose a long random key and keep it private:

```sh
MODE=live SERVICE_KEY="paste-32-or-more-characters" npm start
```

Add `BIND=0.0.0.0` to reach it from a phone on the same network, then open `http://<this computer's address>:8301/`. Everyone with the key can read and change the data. Outside your own network, put it behind HTTPS.

**In your own code:**

```js
import { parseBatch } from "./shared/bloom-core.js";
import { record, summarize } from "./src/index.js";

const records = parseBatch(record, rows);
console.log(summarize(records));
```

## What it does

- Groups prices by company and Indian trading day, with open, high, low, last price, change and volume.
- Adds up the volume of separate observations, and never adds a daily bar on top of them.
- Makes bars of 1, 5, 15, 30 or 60 minutes counted from 09:15, or of a day.
- Shows whether the market is open, including holidays and the closing auction.
- Shows when each price was observed, and whether it is live, delayed, from the last close or out of date.

## Real data

- **End of day, free.** Download the NSE or BSE bhavcopy in your browser and add it with “Choose price files”. Zip files and many days at once are fine. Companies listed only on BSE, and companies listed since the bundled list was made, appear when a file contains them.
- **Live, for yourself only.** `collect.mjs upstox` reads prices through your own Upstox account. Set `UPSTOX_TOKEN` and `UPSTOX_KEYS`. Upstox does not allow you to show these prices to anyone else.
- **Live, for the public.** This needs a data licence from NSE or BSE.

NSE's website terms prohibit automated data collection, so nothing here reads an exchange website.

Fetch from a public source into a running live service:

```sh
SERVICE_KEY="the same key" node collect.mjs            # lists the sources and their terms
SERVICE_KEY="the same key" node collect.mjs <source> --every 30
```

You can import CSV or JSON on the page. Dates are read day first, a time without a zone is Indian time, and a column such as `revenue (crore)` is converted to rupees.

## The company list

`src/companies.json` holds one entry for each company: `key`, `name`, `isin`, `listings`. Groups name their members by `key`. The NSE and BSE listings of one company are joined by the issuer part of the ISIN, so nothing appears twice.

- Companies, symbols and ISINs: [TickerTruth NSE India Security Master](https://huggingface.co/datasets/tickertruthorg/nse-india-security-master), CC BY 4.0, as of 16 July 2026. Names were changed to normal capitals. Checked against the [India ISIN Database](https://github.com/captn3m0/india-isin-data), CC0.
- Index members are kept by hand in `tools/groups.json`. Check them when NSE (end of March and September) and BSE (June and December) change their indices.
- To rebuild: `node tools/companies.mjs <nse_security_master.csv>`.

Other functions can use the same list and the same loaded prices:

```js
import { openMarket } from "./src/market.js";
const market = await openMarket();
market.companies(); market.groups(); market.quotes();
market.records({ instruments: ["NSE:SBIN"], days: 250 }); // contract records for 01
```

Prices are as traded on the day. They are not adjusted for splits and bonuses.

## Files

| File | Purpose |
|---|---|
| `src/index.js` | The rules. No network, storage or clock |
| `src/page.js`, `src/companies.js` | The page |
| `src/companies.json` | Every NSE company and the index groups |
| `src/market.js` | Reads exchange files and keeps them in this browser |
| `src/hi.json` | Hindi text |
| `src/import.js`, `src/kit.js` | File import, saving and forms |
| `src/sample.json` | Invented sample records |
| `shared/` | Common Bloom files. Change them in bloom-infrastructure, not here |
| `server.js` | The optional service |

The service speaks Bloom contract v2: `GET /healthz`, `GET /v2/schema`, `GET /v2/view`, `GET /v2/stream` and `POST /v2/ingest`. Run the tests with `npm test`.

Bloom gives information, not investment advice.
