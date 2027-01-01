/**
 * Fetches public sources and hands them to the running service. Node 22.13 or newer.
 *   SERVICE_KEY=... node collect.mjs rbi sebi            fetch once
 *   SERVICE_KEY=... node collect.mjs rbi sebi --every 30 repeat every 30 minutes
 * Start the service first with MODE=live. SERVICE_URL is needed only if it is not on this computer's default port.
 */
import { readFileSync } from "node:fs";
import { SOURCES } from "./src/sources.js";

const MAX = 10 * 1024 * 1024;
const manifest = JSON.parse(readFileSync(new URL("bloom.json", import.meta.url), "utf8"));
const base = process.env.SERVICE_URL ?? `http://127.0.0.1:${8300 + Number(manifest.id)}`;
const args = process.argv.slice(2), flag = args.indexOf("--every");
const every = flag < 0 ? null : Number(args.splice(flag, 2)[1]);
const sources = args.map((id) => SOURCES.find((s) => s.id === id) ?? stop(`There is no source called "${id}".`));
if (!sources.length) stop(`Choose one or more sources:\n${SOURCES.map((s) => `  ${s.id.padEnd(10)}${s.name}\n${" ".repeat(12)}${s.terms}`).join("\n")}`);
if (!process.env.SERVICE_KEY) stop("Set SERVICE_KEY to the key of the running service.");
const slowest = Math.max(...sources.map((s) => s.minMinutes));
if (every !== null && !(every >= slowest && every <= 10080)) stop(`--every needs a number of minutes from ${slowest} to 10080.`);

function stop(message) { console.error(message); process.exit(2); }

async function get(url, { headers = {}, method = "GET", body } = {}) {
  const host = new URL(url).host;
  let response;
  try { response = await fetch(url, { method, body, headers: { "user-agent": "Mozilla/5.0 (compatible; feed reader)", ...headers }, signal: AbortSignal.timeout(30000) }); } catch (error) { throw new Error(`${host} could not be reached (${error.cause?.code ?? error.name})`); }
  if (!response.ok) { await response.body?.cancel(); throw new Error(`${host} answered with HTTP ${response.status}`); }
  const chunks = []; let size = 0;
  for await (const chunk of response.body) { if ((size += chunk.length) > MAX) throw new Error(`${host} sent too much data`); chunks.push(chunk); }
  return Buffer.concat(chunks).toString("utf8");
}
async function service(path, options = {}) {
  let response;
  try { response = await fetch(new URL(path, base), { ...options, headers: { authorization: `Bearer ${process.env.SERVICE_KEY}`, "content-type": "application/json" }, signal: AbortSignal.timeout(30000) }); } catch { throw new Error(`The service at ${base} is not running`); }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message ?? `The service answered with HTTP ${response.status}`);
  return data;
}

async function collect(source) {
  const view = await service("v2/view?limit=5000");
  if (view.mode !== "live") throw new Error("The service holds sample data. Start it with MODE=live");
  const known = new Set(view.records.map((r) => `${r.instrument ?? r.country}\n${r.uid}`));
  const rows = await source.fetch({ get, env: process.env, now: new Date().toISOString(), has: (subject, uid) => known.has(`${subject}\n${uid}`), records: view.records });
  let changed = 0;
  for (let i = 0; i < rows.length; i += 2000) changed += (await service("v2/ingest", { method: "POST", body: JSON.stringify(rows.slice(i, i + 2000)) })).changed;
  console.log(`${source.name}: ${rows.length} read, ${changed} new or changed`);
}

/** One failing source never stops the others. Repeated failures wait longer, up to a day. */
async function follow(source, failures = 0) {
  try { await collect(source); failures = 0; } catch (error) { console.error(`${source.name}: ${error.message}`); failures += 1; if (every === null) process.exitCode = 1; }
  if (every !== null) setTimeout(follow, Math.min(every * 2 ** failures, 1440) * 60000, source, failures);
}
await Promise.all(sources.map((s) => follow(s)));
