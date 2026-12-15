// The kit meter's report, taken over https by the local server (scripts/serve-local.mjs --lan --https), at
// /.well-known/nswp-meter on every site's address. A world can't reach the laptop's plain-http drop page: every
// kit world's content rules allow connections to https addresses only (connect-src https: wss:). The local server
// is https already, with the certificate the owner accepts for the laptop's pages, so a report can come here by
// itself, if the browser lets a public page reach a home-network address (docs/owner-quest-checks.md, check 86).
//
// Only `NSWP-METER {...}` and `NSWP-METER-CHECK {...}` lines are taken, 64 KB at most a body, each saved as a file
// of its own in ~/.local/state/nswp/meter-inbox/ (or NSWP_METER_INBOX), which scripts/quest-meter-read.mjs reads.
// Nothing else is written, and nothing is ever sent back but whether it was saved.
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const METER_DROP_PATH = "/.well-known/nswp-meter";
export const METER_DROP_MOST = 64 * 1024;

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
export function meterDrop(req, res, { inbox = meterInbox(), now = () => new Date() } = {}) {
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
    console.log(`  meter: ${lines.length} line(s) saved as ${join(inbox, name)}`);
    res.writeHead(200, { ...ASKED, "content-type": "application/json" }).end(JSON.stringify({ saved: name, lines: lines.length }));
  });
  req.on("error", () => {});
}
