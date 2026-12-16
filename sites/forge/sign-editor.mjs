// Prepare only the reviewed editor announcement, with no network access.
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { buildWorldEvent, verifyEvent, finalizeEvent, parseWorldEvent, getPublicKey } from "@nswp/core";
import { publisher, origin } from "./src/doors.ts";
const dir = join(import.meta.dirname, "door");
const read = file => JSON.parse(readFileSync(join(dir,file),"utf8"));
const old = read("forge.event.json");
const draft = buildWorldEvent(read("world.json"));
const world = parseWorldEvent({...draft, pubkey:publisher});
if (!verifyEvent(old) || old.pubkey!==publisher || !world.ok || world.value.d !== "forge" ||
    world.value.url !== origin+"/" || !world.value.topics.includes("forge")) throw Error("Unexpected editor identity");
if (draft.content === old.content && JSON.stringify(old.tags) === JSON.stringify(draft.tags)) {
  console.log("Already signed",old.id);
} else {
  const secret = Buffer.from(readFileSync(join(homedir(), ".config/nswp/forge.key"),"utf8").trim(),"hex");
  try {
    if (getPublicKey(secret) !== publisher) throw Error("Wrong Forge publisher");
    draft.created_at = Math.max(Math.floor(Date.now()/1000), old.created_at+1);
    const event = finalizeEvent(draft, secret);
    if (!verifyEvent(event) || !parseWorldEvent(event).ok) throw Error("Invalid editor announcement");
    writeFileSync(join(dir,"forge.event.json"),JSON.stringify(event,null,2)+"\n");
    console.log("Prepared",event.id);
  } finally { secret.fill(0); }
}
