import { afterEach, expect, it, vi } from "vitest";
import { room } from "nswp-sdk";
import { readValueWord } from "../../../packages/sdk/src/room-values.js";
import { Coop, editInvite } from "../src/coop.js";

const origin = "https://forge.test";
const host = "a".repeat(64), guest = "b".repeat(64), other = "c".repeat(64);
const session = "1".repeat(24);
const link = origin + "/#forge-invite=" + session + "." + host;
const root = "d".repeat(64);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function editor(self: string) {
  vi.useFakeTimers();
  vi.stubGlobal("location", new URL(link));
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("addEventListener", vi.fn());
  const events = new Map<string, (...args: unknown[]) => void>();
  const line = {
    self: { pubkey: self }, members: [host, guest, other].filter(k => k !== self).map(pubkey => ({pubkey, name:"Guest"})),
    on: (key:string, handler:(...args:unknown[])=>void) => events.set(key,handler),
    tellValue:vi.fn(), sendPose:vi.fn(), block:vi.fn(), leave:vi.fn(),
  };
  const join = vi.spyOn(room, "join").mockResolvedValue(line as never);
  type Row = { id:string; act:(text?:string)=>void; hidden?:()=>boolean };
  const rows = new Map<string,Row>();
  const controls = {add:(...items:Row[]) => items.forEach(i=>rows.set(i.id,i)),say:vi.fn()};
  const forge = {root, panel:"team", ready:true, view:{active:true}, setMode:vi.fn(), cancel:vi.fn(), note:vi.fn(), wrist:{rows:(...r:Row[])=>r}};
  const team = new Coop({controls} as never, forge as never);
  const emit = (pubkey:string, key:string, data:unknown) => events.get("value")!({pubkey}, key, data);
  return {team, join, line, emit, act:(id:string,text?:string)=>rows.get(id)!.act(text), rows};
}

it("rejects foreign, malformed and generic room links without opening a session", async () => {
  expect(editInvite(link,origin)).toEqual({host,session});
  const {join,act,team} = editor(guest);
  expect(join).not.toHaveBeenCalled();
  for (const bad of [link.slice(0,-1),link + "&room=lobby",link.replace(origin,"https://another.test"),origin + "/#room=lobby",""]) {
    await act("team-connect",bad);
  }
  expect(join).not.toHaveBeenCalled();
  expect(team.active).toBe(false);
});

it("requires explicit acceptance and pins approval and requests to the invited host", async () => {
  const {team,join,line,emit,act} = editor(guest);
  await act("team-accept");
  expect(join).toHaveBeenCalledWith({name:"forge-"+session, world:origin+"/", maxMembers:4});
  expect(line.tellValue).toHaveBeenCalledTimes(1);
  const [word,to] = line.tellValue.mock.calls[0];
  expect(to).toBe(host);
  const {token} = readValueWord(word)!.value as {token:string};
  const board = {session,start:root,head:root,revision:0,seats:[{key:guest,token,from:0,ack:0,rejected:0}]};
  emit(other,"forge:host",board);
  emit(host,"forge:host",{...board,session:"9".repeat(24)});
  expect(team.blocked).toBe(true);
  emit(host,"forge:host",board);
  expect(team.blocked).toBe(false);
  await act("team-leave");
  expect(line.leave).toHaveBeenCalledOnce();
  emit(host,"forge:host",board);
  expect(team.active).toBe(false);
});

it("never broadcasts boards or sends them to pending and removed builders", async () => {
  const {team,join,line,emit,act,rows} = editor(host);
  await act("team-host");
  const id = join.mock.calls[0][0]!.name!.slice(6);
  const ask = {session:id,host,start:root,token:session,seen:0};
  emit(other,"forge:join",{...ask,session});
  expect(rows.get("team-allow-0")!.hidden!()).toBe(true);
  emit(guest,"forge:join",ask);
  emit(other,"forge:join",{...ask,token:"8".repeat(24)});
  vi.advanceTimersByTime(3000);
  expect(line.tellValue).not.toHaveBeenCalled();
  expect(line.sendPose).toHaveBeenCalledWith({head:{position:[0,0,0],quaternion:[0,0,0,1]}});
  await act("team-allow-0");
  vi.advanceTimersByTime(3000);
  expect(line.tellValue.mock.calls.length).toBeGreaterThan(0);
  for(const [word,to] of line.tellValue.mock.calls) {
    expect(to).toBe(guest);
    expect(word).not.toContain(other);
  }
  await act("team-remove-0");
  expect(line.block).toHaveBeenCalledWith(guest);
  line.tellValue.mockClear();
  vi.advanceTimersByTime(3000);
  expect(line.tellValue).not.toHaveBeenCalled();
  expect(team.hosting).toBe(true);
});
