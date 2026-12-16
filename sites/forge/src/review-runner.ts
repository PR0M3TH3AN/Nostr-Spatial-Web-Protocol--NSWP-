// Only the operator-configured release can supply this envelope. Never accept
// a URL, relay, world recipe, or localStorage as a source of automated trust.
import { getEventHash, isPublicKey, looksLikeWrap, nowSeconds, type NostrEvent } from "@nswp/core";
import type { WorldSigner } from "nswp-sdk/three";
import { readInvite } from "./review-mail.js";

export const RUNNER_ORIGIN = "https://forge.bitblocks.network";
export const RUNNER_PREFIX = "Forge feedback inbox v1 ";
export const RUNNER_TTL = 30 * 86400;
export type RunnerEnvelope = Omit<NostrEvent, "tags">;

// The public file omits the recipient tag. Someone who knows the account can
// check the address. Only the account can open the inner seal.
export class RunnerPermission extends Error {}

export async function runnerInvite(
  s: WorldSigner,
  owner: string,
  record: RunnerEnvelope,
): Promise<string | null> {
  if (!record || typeof record.content !== "string" || record.content.length > 8192 ||
      !isPublicKey(owner) || !Array.isArray(s.more)) return null;
  const active = () => s.pubkey === owner && s.state === "unlocked" && !s.guest && !s.device;
  if (!active()) return null;
  const { pubkey, kind, created_at, content, sig, id } = record;
  const unsigned = { pubkey, kind, created_at, content, tags: [["p", owner]] };
  if (getEventHash(unsigned) !== id) return null;
  const wrap = { ...unsigned, sig, id };
  if (!looksLikeWrap(wrap, owner)) throw Error("Invalid desktop envelope.");
  if (!s.more.includes("messages")) throw new RunnerPermission("Allow Messages to connect your desktop inbox.");
  const message = await s.unwrap(wrap);
  if (!active() || !s.more.includes("messages")) return null;
  if (!message || message.to.length !== 1 || message.to[0] !== owner || message.from === owner ||
      message.at > nowSeconds() + 300 || message.at < nowSeconds() - RUNNER_TTL ||
      !message.text.startsWith(RUNNER_PREFIX)) throw Error("Could not verify desktop inbox.");
  const invite = message.text.slice(RUNNER_PREFIX.length);
  if (readInvite(invite).pubkey !== message.from) throw Error("Wrong desktop inbox.");
  return invite;
}

export async function configuredRunner(s: WorldSigner, owner: string): Promise<string | null> {
  if (location.origin !== RUNNER_ORIGIN) return null;
  const response = await fetch("/forge-runner.json", {
    credentials: "omit", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
  });
  if (response.status === 404) return null;
  if (!response.ok || Number(response.headers.get("content-length")) > 16384) throw Error("Inbox unavailable.");
  const text = await response.text();
  if (text.length > 16384) throw Error("Invalid desktop envelope.");
  const record = JSON.parse(text);
  return record === null ? null : runnerInvite(s, owner, record);
}
