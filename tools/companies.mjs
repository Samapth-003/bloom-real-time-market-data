/**
 * Builds src/companies.json: one entry for each company, joined by the issuer part of its ISIN.
 *   node tools/companies.mjs <listed.csv>
 * listed.csv has the columns nse_symbol, isin, company_name and active_flag. Index membership is kept by hand in tools/groups.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createDirectory, isIsin } from "../shared/bloom-core.js";
import { parseCSV } from "../shared/bloom-ui.js";
import { tidy } from "../src/market.js";

const here = (name) => new URL(name, import.meta.url), json = (name) => JSON.parse(readFileSync(here(name), "utf8"));
const [listed] = process.argv.slice(2), info = json("sources.json");
const companies = new Map(), symbols = new Map();
const add = ({ nse_symbol: s, isin, company_name: name, active_flag: active }) => {
  const symbol = s.trim().toUpperCase(), code = isin.trim().toUpperCase();
  if (/^(false|0|no)$/i.test(active ?? "") || !isIsin(code) || !code.startsWith("INE") || code.slice(7, 9) !== "01") return;
  const issuer = code.slice(0, 7), key = `NSE:${symbol}`;
  if (symbols.has(symbol)) return;
  symbols.set(symbol, issuer);
  const old = companies.get(issuer);
  if (old) return; // A second class of share, such as one with fewer votes, is not a second company.
  companies.set(issuer, { key, name: tidy(name), isin: code, listings: [key] });
};
// Index members come first, so the list is never without them.
for (const r of parseCSV(readFileSync(here("index-companies.csv"), "utf8"))) add(r);
if (listed) for (const r of parseCSV(readFileSync(listed, "utf8"))) add(r);
const list = [...companies.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
createDirectory(list); // Refuses a listing or an ISIN that appears twice.
const groups = json("groups.json").map((g) => ({ ...g, members: g.members.map((m) => { if (!symbols.has(m)) throw new Error(`${g.id}: ${m} is not in the list`); return `NSE:${m}`; }) }));
const banks = list.filter((c) => /\bbank\b/i.test(c.name)).map((c) => c.key);
groups.splice(1, 0, { id: "BANKS", name: "All banks", asOf: info.asOf, source: { name: "Every NSE company in this list that is a bank by name" }, members: banks });
const line = (x) => JSON.stringify(x);
writeFileSync(here("../src/companies.json"), `{"asOf":${line(info.asOf)},"sources":${line(info.sources)},\n"groups":[\n${groups.map(line).join(",\n")}\n],\n"companies":[\n${list.map(line).join(",\n")}\n]}\n`);
console.log(`${list.length} companies`);
