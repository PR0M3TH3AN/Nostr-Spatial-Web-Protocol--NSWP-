import type { Forge } from "./forge.js";
import { kept, type Result } from "./outbox.js";
import type { Part, Reading } from "./speed-run.js";

export type Measurement = { answer: string; result?: Result };
type Driver = (signal: AbortSignal, key: Part) => Promise<Measurement | undefined>;
// Use the same clocks, reporting gates and cleanup as their individual controls.
// Only a manual measurement owns this Stop. Never cancel the room-cost controls.
export const singleTests = new WeakMap<Forge, () => (() => void) | undefined>();
export const scenes = new WeakMap<Forge, Driver>();
export const houses = new WeakMap<Forge, Driver>();
export function receipt({ answer, result }: Measurement): Reading {
  const suffix = !result ? "On this device only" : ({
    asks: "Kept here", off: "Sharing off", sent: "Sent", sending: "Sending",
    unconfirmed: "Delivery unconfirmed", limit: "BitPulse full", closed: "BitPulse unavailable", refused: "BitPulse declined"
  })[result.state];
  const sent=result?.state==="sent";
  const status=result && !sent && !kept().some(r=>r.body.nonce===result.body.nonce)
    ? "Not sent · Couldn’t save this result" : suffix;
  return { outcome:"done", sent, note: status + (answer ? " · " + answer.slice(0,158) : ""), nonce: result?.body.nonce };
}
