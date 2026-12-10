const SITE_ORIGIN = "https://sulinger4.github.io";
const LIMIT = 32768;
const PREFIXES = ["IH", "IF", "IC", "IM"];
const REQUIRED = ["spotPrice", "futuresPrice", "basis", "premiumDiscountRatePct", "annualizedRate"];
const ADJUSTED = ["periodDividend", "correctedBasis", "adjustedAnnualizedRate"];

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Access-Control-Allow-Origin": SITE_ORIGIN,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function readSnapshot(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("missing body");
  const bytes = new Uint8Array(LIMIT);
  let offset = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (offset + value.length > LIMIT) {
      await reader.cancel();
      throw new Error("body too large");
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)));
}

function snapshotForStorage(input, now) {
  const { marketDate, tradingDay, snapshot } = input;
  const { source, quoteTime, oldestQuoteTime, rows } = snapshot;
  const newest = Date.parse(quoteTime);
  const oldest = Date.parse(oldestQuoteTime);
  if (source !== "RQData" || !/^\d{4}-\d{2}-\d{2}$/.test(marketDate) ||
      typeof tradingDay !== "boolean" || !Number.isFinite(newest) ||
      !Number.isFinite(oldest) || oldest > newest || newest > now + 30000 ||
      !Array.isArray(rows) || rows.length !== 16) {
    throw new Error("invalid snapshot");
  }
  const contracts = new Set();
  const counts = Object.fromEntries(PREFIXES.map((prefix) => [prefix, 0]));
  const clean = rows.map(({ prefix, contract, ...metrics }) => {
    if (typeof contract !== "string" || !/^(IH|IF|IC|IM)\d{4}$/.test(contract) ||
        contract.slice(0, 2) !== prefix || contracts.has(contract) ||
        !REQUIRED.every((key) => Number.isFinite(metrics[key])) ||
        metrics.spotPrice <= 0 || metrics.futuresPrice <= 0 ||
        !(ADJUSTED.every((key) => metrics[key] === null) ||
          ADJUSTED.every((key) => Number.isFinite(metrics[key])))) {
      throw new Error("invalid contract");
    }
    contracts.add(contract);
    counts[prefix]++;
    return { prefix, contract, ...Object.fromEntries([...REQUIRED, ...ADJUSTED].map((key) => [key, metrics[key]])) };
  });
  if (!PREFIXES.every((prefix) => counts[prefix] === 4)) throw new Error("incomplete contract group");
  const display = Date.parse(snapshot.displayQuoteTime);
  const quoteDate = new Date(newest + 8 * 3600000).toISOString().slice(0, 10);
  const close = Date.parse(quoteDate + "T15:00:00+08:00");
  const closingDisplay = display === close && newest >= close - 60000 && newest < close && now >= close + 60000;
  return { marketDate, tradingDay, snapshot: {
    ...(closingDisplay ? { displayQuoteTime: new Date(display).toISOString() } : {}),
    source, quoteTime: new Date(newest).toISOString(),
    oldestQuoteTime: new Date(oldest).toISOString(), rows: clean,
  } };
}

function marketStatus(record, now) {
  if (!record) return "waiting";
  const china = new Date(now + 8 * 60 * 60 * 1000);
  const date = china.toISOString().slice(0, 10);
  const weekday = china.getUTCDay();
  const minute = china.getUTCHours() * 60 + china.getUTCMinutes();
  const tradingDay = record.marketDate === date ? record.tradingDay : weekday > 0 && weekday < 6;
  if (!tradingDay || !((minute >= 570 && minute <= 690) || (minute >= 780 && minute <= 900))) return "closed";
  return now - Date.parse(record.snapshot.oldestQuoteTime) > 120000 ? "stale" : "trading";
}

async function authorized(request, secret) {
  if (typeof secret !== "string" || secret.length < 32) return false;
  const auth = request.headers.get("Authorization") ?? "";
  if (auth.length > 1024) return false;
  const encoder = new TextEncoder();
  const hash = (value) => crypto.subtle.digest("SHA-256", encoder.encode(value));
  const [received, expected] = await Promise.all([hash(auth), hash("Bearer " + secret)]);
  const left = new Uint8Array(received);
  const right = new Uint8Array(expected);
  let mismatch = 0;
  for (let i = 0; i < left.length; i++) mismatch |= left[i] ^ right[i];
  return mismatch === 0;
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/api/realtime") return json({ error: "not found" }, 404);
    try {
      if (request.method === "GET") {
        const row = await env.SNAPSHOTS.prepare("SELECT payload FROM latest_snapshot WHERE id = 1").first();
        const record = row ? JSON.parse(row.payload) : null;
        return json({ status: marketStatus(record, Date.now()), snapshot: record?.snapshot ?? null });
      }
      if (request.method !== "PUT") return json({ error: "method not allowed" }, 405);
      if (!await authorized(request, env.UPLOAD_TOKEN)) return json({ error: "unauthorized" }, 401);
      let record;
      try {
        record = snapshotForStorage(await readSnapshot(request), Date.now());
      } catch {
        return json({ error: "invalid snapshot" }, 400);
      }
      await env.SNAPSHOTS.prepare(`
        INSERT INTO latest_snapshot (id, quote_ms, market_date, payload) VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET quote_ms = excluded.quote_ms, market_date = excluded.market_date, payload = excluded.payload
        WHERE excluded.quote_ms >= latest_snapshot.quote_ms
          AND excluded.market_date >= latest_snapshot.market_date
          AND excluded.payload != latest_snapshot.payload
      `).bind(Date.parse(record.snapshot.quoteTime), record.marketDate, JSON.stringify(record)).run();
      return json({ ok: true });
    } catch {
      return json({ error: "snapshot service unavailable" }, 503);
    }
  },
};
