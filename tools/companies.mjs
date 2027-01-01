/**
 * Builds src/companies.json: one entry for each company, joined by the issuer part of its ISIN.
 *   node tools/companies.mjs <listed.csv>
 * listed.csv has the columns nse_symbol, isin, company_name and active_flag. Index membership is kept by hand in tools/groups.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createDirectory, isIsin } from "../shared/bloom-core.js";
import { parseCSV } from "../shared/bloom-ui.js";

const here = (name) => new URL(name, import.meta.url), json = (name) => JSON.parse(readFileSync(here(name), "utf8"));
const [listed] = process.argv.slice(2), info = json("sources.json");
/** "HDFC BANK LIMITED" becomes "HDFC Bank Limited". Short words that are not initials, and long words that are. */
const WORDS = new Set("AND THE OF OIL TEA SUN ONE STAR AIR GAS NEW TIME CITY LIFE LAND GOLD HOME RAJ BOX CAR BIO DAY RAIN EASY DATA PIPE WIRE TUBE CELL CARD FARM FOOD CROP TREE ROSE MAX SEA DYE EGG ICE EYE OAK ART WIN SKY FIVE COOK YES RAM SRI LAL JET ARO ZEN ACE PAGE PARK".split(" "));
const INITIALS = new Set("IDFC ICICI BASF CESC IFCI IDBI IIFL ITDC KIOCL MOIL ICRA IRFC IRCTC IRCON BEML CEAT NIIT INOX ESAB ESAF ELGI EIH GAIL SAIL NACL NELCO MOSCHIP RITES HUDCO BHEL AGI ABB ACC IOL ITI ITC AIA AKI CIE DAM IRB UCO UPL UTI IFB IFGL DCB IOL MIC NIBE ACS AMC ADF EMS EPL LIC IVP TIL UFO HEG SEL EKI KEI EFC AUM IG IT UP AU OM II III IV".split(" "));
const tidy = (name) => name.trim().replace(/\s+/g, " ").replace(/[A-Za-z']+/g, (w, at) => {
  if (w !== w.toUpperCase()) return w;
  if (w === "AND" || w === "OF" || (w === "THE" && at)) return w.toLowerCase();
  if (w === "OM") return "Om";
  return INITIALS.has(w) || (!WORDS.has(w) && (w.length < 4 || !/[AEIOUY]/.test(w))) && w !== "LTD" && w !== "CO" ? w : w[0] + w.slice(1).toLowerCase();
});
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
