// The owner's Sessions relay, carried by the local server on each site's own address (docs/backlog/
// build-from-inside-a-world.md, part 3, item (b)). The relay (nswp-agents `sessions-channel/relay.mjs`) listens on this
// machine or the owner's own network, on plain ws. A world's page is https, so its browser refuses plain ws, and every
// world's content rules allow wss only. So the local server takes the page's upgrade at `/sessions-relay` on the
// page's own https address, with the certificate the headset has already accepted, and carries it to the relay.
//
// Carried as it came: the request's headers go on unchanged (the page's Origin above all, which the relay checks
// against NSWP_RELAY_ORIGINS), but for Host, which names the relay, and the path, which is the relay's own. The page
// signs the relay's sign-in (NIP-42) with the address it connected to, wss://<site>/sessions-relay, which the relay
// takes through NSWP_RELAY_URLS (nswp-agents 166).
import { connect } from "node:net";

/** Where a page finds the relay on its own address. Named in /.well-known/nswp-local.json as `sessionsRelay`. */
export const SESSIONS_RELAY_PATH = "/sessions-relay";

/** This machine, or an address of its own network: the only places a relay is carried to. */
const nearby = (host) => host === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)\d{1,3}\.\d{1,3}(\.\d{1,3})?$/.test(host);

/**
 * The relay to carry to, from `--sessions-relay <ws://host:port>` or NSWP_SESSIONS_RELAY: `{ host, port, path }`, or
 * `{ refused }` saying why. Only plain ws (the relay's own), and only on this machine or its own network: anywhere
 * else would carry the owner's sessions off it.
 */
export function relayTarget(text) {
  if (typeof text !== "string" || !text) return { refused: "no relay given" };
  let u;
  try {
    u = new URL(text);
  } catch {
    return { refused: `${text.slice(0, 80)} is not an address` };
  }
  if (u.protocol !== "ws:") return { refused: `${u.protocol} is not the relay's own plain ws: give its ws:// address` };
  if (u.username || u.password) return { refused: "a relay's address carries no name or password" };
  if (!nearby(u.hostname)) return { refused: `${u.hostname} is not this machine or its own network` };
  return { host: u.hostname, port: Number(u.port || 80), path: `${u.pathname || "/"}${u.search}` };
}

/** The relay asked for on the command line or in the environment, or null where none was. */
export function relayAsked(argv, env) {
  const at = argv.indexOf("--sessions-relay");
  if (at >= 0) return argv[at + 1] ?? "";
  return env.NSWP_SESSIONS_RELAY || null;
}

/**
 * What the relay is to be told, for sites served on `ports`: `NSWP_RELAY_ORIGINS` (the pages' addresses) and
 * `NSWP_RELAY_URLS` (the addresses a page signs in to it with). Null over plain http: the kit's Sessions tab is only
 * on a secure page, so no page could use the relay. With --https alone a page is at localhost or 127.0.0.1 (both
 * answered); with --lan --https only at this machine's `address` on its network.
 */
export function relayLists({ https, address, ports }) {
  if (!https) return null;
  const at = ports.flatMap((port) => (address ? [address] : ["localhost", "127.0.0.1"]).map((host) => `${host}:${port}`));
  return { origins: at.map((h) => `https://${h}`).join(","), urls: at.map((h) => `wss://${h}${SESSIONS_RELAY_PATH}`).join(",") };
}

/**
 * Carry one upgrade (`req`, its `socket` and what came after its head) to the relay at `target`. The request line
 * names the relay's own path, Host names the relay, and every other header goes on as it came, Origin included.
 * Then the two sides are joined both ways, and either closing closes the other.
 */
export function carryUpgrade(req, socket, head, target, open = connect) {
  const relay = open(target.port, target.host);
  const done = () => {
    relay.destroy();
    socket.destroy();
  };
  relay.on("error", done);
  socket.on("error", done);
  relay.on("connect", () => {
    const lines = [`GET ${target.path} HTTP/1.1`, `Host: ${target.host}:${target.port}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (req.rawHeaders[i].toLowerCase() === "host") continue;
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    relay.write(`${lines.join("\r\n")}\r\n\r\n`);
    if (head?.length) relay.write(head);
    relay.pipe(socket);
    socket.pipe(relay);
  });
  relay.on("close", () => socket.destroy());
  socket.on("close", () => relay.destroy());
}
