import { expect, it } from "vitest";
import { tavern } from "../../../trials/forge-ai-inn.mjs";
import { campDrawing } from "../../../trials/forge-ai-camp.mjs";
import { checked } from "../src/library.js";
import { DialogueRunner, memoryStore } from "nswp-sdk/dialogue";
import { Circuits } from "../src/circuits.js";
import { stationTalk, stationHost, trailChoice } from "../src/ranger-talk.js";
import { made } from "./workshop-page.js";

it("takes the task back, awards a light once after a real beacon press and undoes the inn", async () => {
  const t = made(checked(campDrawing()));
  t.page.rehearsing = () => true;
  t.page.kept = () => false;
  await t.w.rehearse();
  const before=t.state();
  const queries:string[]=[];
  const run:typeof t.run=(command,input={})=>{
    if(command==="search"&&"query" in input)queries.push(String(input.query));
    return t.run(command,input);
  };
  const result = await tavern(run,0,0);
  if(((await run("world")).store as string[]).includes("store:bar")){
    const stock=["bar","stool","barrel","tankard","bottles","lantern","chandelier","bench","trestle"];
    expect(queries).toEqual(expect.arrayContaining(stock.map(id=>"store:"+id)));
    expect(t.state().models).toHaveLength(7);
    expect(result.budget.draws).toBeLessThanOrEqual(result.budget.target.draws);
  }
  expect(result.kept).toBe(false);
  expect(result.standIn).toContain("station robot");
  expect(result.review.issues).toEqual([]);
  expect(result.passes).toEqual([[]]);
  const s=t.state(), actor=s.ranger!.actor!;
  expect(s.climate?.kind).toBe("Rain");
  expect(s.signs?.find(p=>p.id===actor.station)?.channel).toBe(s.dive);
  expect(stationTalk(actor,s.ranger!.greeting).speaker).toBe("Mara");
  expect(s.effects?.find(e=>e.kind==="Lamp")?.channel).toBe(3);
  const c=new Circuits();
  c.configure(s.signs!);
  c.startRules(s.rules);
  const host=stationHost(actor,()=>true,()=>false,trailChoice(()=>true,()=>false,()=>{}),
    ch=>c.active(ch),cue=>c.rules!.reply(cue));
  const runner=new DialogueRunner(stationTalk(actor,s.ranger!.greeting),{
    ...host,world:"tavern",visitor:"traveller",store:memoryStore(),say(){}
  });
  const ask=()=>{
    expect(runner.open().options[0].say).toBe("Any work?");
    return runner.choose(0)!.options.map(o=>o.say);
  };
  const press=()=>c.press(s.signs!.find(p=>p.channel===2)!);
  press();
  expect(ask()).toContain("I’ll take it.");
  runner.choose(0);
  expect(c.active(1)).toBe(true);
  expect(c.active(2)).toBe(false);
  expect(ask()).not.toContain("I’ll take it.");
  const check=runner.choose(1)!;
  expect(check.options.map(o=>o.say)).toEqual(["I’ll go and check."]);
  runner.choose(0);
  expect(c.active(3)).toBe(false);
  expect(ask()[0]).toMatch(/give the task back/);
  runner.choose(0);
  expect(c.active(1)).toBe(false);
  expect(c.active(3)).toBe(false);
  ask();
  runner.choose(0);
  press();
  expect(c.active(2)).toBe(true);
  expect(ask()[1]).toMatch(/reward/);
  expect(runner.choose(1)!.options[0].say).toBe("The beacon burns.");
  runner.choose(0);
  expect(c.active(3)).toBe(true);
  expect(c.active(1)).toBe(false);
  expect(ask()).toEqual(["Leave it for now."]);
  expect(c.trace.filter(e=>e.channel===3 && e.on)).toHaveLength(1);
  expect((await t.build("second",[{do:"use",asset:"bartender",set:{x:0,y:1,z:0,beaconX:2,beaconZ:3}}])).ok).toBe(false);
  t.undo();
  expect(t.state()).toEqual(before);
});
