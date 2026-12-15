// The kit meter's report, taken over https by the local server (scripts/serve-local.mjs --lan --https), at
// /.well-known/nswp-meter on every site's address. A world can't reach the laptop's plain-http drop page: every
// kit world's content rules allow connections to https addresses only (connect-src https: wss:). The local server
// is https already, with the certificate the owner accepts for the laptop's pages, so a report can come here by
// itself, if the browser lets a public page reach a home-network address (docs/owner-quest-checks.md, check 86).
//
// Only `NSWP-METER {...}` and `NSWP-METER-CHECK {...}` lines are taken, 64 KB at most a body, each saved as a file
// of its own in ~/.local/state/nswp/meter-inbox/ (or NSWP_METER_INBOX), which scripts/quest-meter-read.mjs reads.
// Nothing else is written, and nothing is ever sent back but whether it was saved. Any page on any device on this
// network may send here, so the inbox is kept to its newest 500 reports and 50 MB: the oldest go first.
import { mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const METER_DROP_PATH = "/.well-known/nswp-meter";
export const METER_DROP_MOST = 64 * 1024;
/** The most the inbox keeps: its newest reports, by count and by size together. */
export const METER_INBOX_KEEP = { files: 500, bytes: 50 * 1024 * 1024 };
const SAVED = /^\d{8}-\d{6}-[0-9a-f]{1,6}-meter\.txt$/;

/**
 * Drops the oldest reports until the inbox holds at most `keep.files` of them and `keep.bytes` in all. Only files
 * this drop saved (by their name) are counted or removed: anything else in the folder is left alone. Returns the
 * names removed.
 */
export function keepNewest(inbox, keep = METER_INBOX_KEEP) {
  let saved;
  try {
    saved = readdirSync(inbox)
      .filter((name) => SAVED.test(name))
      .map((name) => {
        const st = statSync(join(inbox, name));
        return { name, at: st.mtimeMs, size: st.size };
      });
  } catch {
    return [];
  }
  // Oldest first: by when it was written, then by name (which begins with the time it came).
  saved.sort((a, b) => a.at - b.at || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  let bytes = saved.reduce((n, f) => n + f.size, 0);
  const removed = [];
  while (saved.length && (saved.length > keep.files || bytes > keep.bytes)) {
    const oldest = saved.shift();
    bytes -= oldest.size;
    try {
      unlinkSync(join(inbox, oldest.name));
      removed.push(oldest.name);
    } catch {
      /* already gone */
    }
  }
  return removed;
}

/** The folder reports are saved in. */
export function meterInbox(env = process.env) {
  return env.NSWP_METER_INBOX || join(homedir(), ".local", "state", "nswp", "meter-inbox");
}

/** Whether a body is only meter lines: each `NSWP-METER {...}` or `NSWP-METER-CHECK {...}`, its JSON whole. */
export function meterLines(text) {
  const lines = String(text).split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return null;
  for (const line of lines) {
    const m = /^(NSWP-METER|NSWP-METER-CHECK) (\{.*\})$/.exec(line.trim());
    if (!m) return null;
    try {
      const v = JSON.parse(m[2]);
      if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    } catch {
      return null;
    }
  }
  return lines.map((l) => l.trim());
}

// Any page may send here: a world is on its own public address, and the report names no one. A browser asks before
// a public page reaches a home-network address, and wants this answer to its question first (Private Network Access).
const ASKED = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "access-control-allow-private-network": "true",
  "access-control-max-age": "600",
  "cache-control": "no-store",
};

/**
 * Answers a request for METER_DROP_PATH: OPTIONS with what may be sent, POST by saving its meter lines, anything
 * else refused. `now` and `inbox` are for tests.
 */
export function meterDrop(req, res, { inbox = meterInbox(), now = () => new Date(), keep = METER_INBOX_KEEP } = {}) {
  if (req.method === "OPTIONS") return res.writeHead(204, ASKED).end();
  if (req.method !== "POST") return res.writeHead(405, { ...ASKED, allow: "POST, OPTIONS", "content-type": "text/plain" }).end("POST a meter report here\n");
  const chunks = [];
  let size = 0;
  let over = false;
  req.on("data", (c) => {
    if (over) return;
    size += c.length;
    if (size > METER_DROP_MOST) {
      over = true;
      res.writeHead(413, { ...ASKED, "content-type": "text/plain" }).end("too big\n");
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => {
    if (over) return;
    const lines = meterLines(Buffer.concat(chunks).toString("utf8"));
    if (!lines) return res.writeHead(400, { ...ASKED, "content-type": "text/plain" }).end("only NSWP-METER lines\n");
    const t = now();
    const stamp = t.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
    const name = `${stamp}-${Math.random().toString(16).slice(2, 8)}-meter.txt`;
    try {
      mkdirSync(inbox, { recursive: true });
      writeFileSync(join(inbox, name), lines.join("\n") + "\n", { flag: "wx" });
    } catch {
      return res.writeHead(500, { ...ASKED, "content-type": "text/plain" }).end("not saved\n");
    }
    const dropped = keepNewest(inbox, keep);
    console.log(`  meter: ${lines.length} line(s) saved as ${join(inbox, name)}${dropped.length ? ` (${dropped.length} oldest dropped: the inbox keeps its newest ${keep.files}, ${Math.round(keep.bytes / 1048576)} MB at most)` : ""}`);
    res.writeHead(200, { ...ASKED, "content-type": "application/json" }).end(JSON.stringify({ saved: name, lines: lines.length }));
  });
  req.on("error", () => {});
}
