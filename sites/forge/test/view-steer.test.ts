// Getting around without a mouse: which scrolls are a touchpad's, that a real mouse stays as it was, and the three buttons' movements.
import {expect,it,vi,afterEach,beforeEach,describe} from "vitest";
import * as T from "three";
import {desk} from "./desk.js";
import {looksLike,ScrollKind,setFingersTurn,spreads} from "../src/touchpad.js";
import {zoomed} from "../src/view-steer.js";

beforeEach(()=>{vi.stubGlobal("innerHeight",1000);vi.stubGlobal("innerWidth",1000);setFingersTurn(true);});
afterEach(()=>vi.unstubAllGlobals());
const px=(deltaX:number,deltaY:number,ticks?:number)=>({deltaX,deltaY,deltaMode:0,wheelDeltaX:deltaX?ticks??-deltaX:0,wheelDeltaY:deltaY?ticks??-deltaY:0});
const slide=(deltaX:number,deltaY:number,timeStamp:number,more={})=>({...px(deltaX,deltaY),timeStamp,...more});
const pose=(g:T.Group)=>[...g.position.toArray(),...g.quaternion.toArray(),...g.scale.toArray()];

describe("a wheel or a touchpad",()=>{
  it.each([
    ["a notch on Windows",px(0,100,-120)],["a notch on Linux",px(0,120,-120)],["an older Chrome on Linux",px(0,53,-120)],["three notches at once",px(0,300,-360)],
    ["a fine wheel, an eighth of a notch",px(0,12.5,-15)],["a fine wheel on Linux",px(0,15,-15)],
    ["Firefox, in lines",{deltaX:0,deltaY:3,deltaMode:1}],["a wheel tipped to the side",px(100,0,-120)],["a leap that may be either",px(0,64)],["a leap in threes",px(0,84,-252)],["nothing",px(0,0)],
  ])("%s is a wheel",(_,e)=>expect(looksLike(e)).toBe("wheel"));
  it.each([
    ["slow, straight down",px(0,1)],["slow, to the side",px(-2,0)],["at a slant",px(3,-7)],["fast, at a slant",px(40,120)],["on Linux, in threes",px(0,4,-12)],["five points, in threes",px(0,5,-15)],["on a screen drawn larger",px(0,2.6666667,-8)],["in parts of a point",px(0,2.35)],["Firefox",{deltaX:0,deltaY:6,deltaMode:0}],
  ])("%s is a touchpad",(_,e)=>expect(looksLike(e)).toBe("touchpad"));
  it("on a Mac a wheel gives parts of a point, and a touchpad whole ones",()=>{
    expect(looksLike(px(0,4.000244140625,-12),true)).toBe("wheel");
    expect(looksLike(px(0,4,-12),true)).toBe("touchpad");
    expect(looksLike(px(0,84,-252),true)).toBe("wheel");
  });
  it("a spread is told from a wheel with Ctrl held",()=>{
    expect(spreads({...px(0,-2.5,120),ctrlKey:true})).toBe(true);
    expect(spreads({...px(0,-2.5,120)})).toBe(false);
    for(const e of [px(0,-100,120),px(0,-53,120),px(0,-12.5,15),{deltaX:0,deltaY:3,deltaMode:1}])expect(spreads({...e,ctrlKey:true})).toBe(false);
  });
  it("is settled once for a gesture, not with every scroll",()=>{
    const k=new ScrollKind();
    expect(k.told(slide(0,2,1000))).toBe("touchpad");
    // In full swing it scrolls just as far as a notch.
    expect(k.told(slide(0,120,1016,{wheelDeltaY:-120}))).toBe("touchpad");
    expect(k.fresh).toBe(false);
    expect(k.told(slide(0,120,1400,{wheelDeltaY:-120}))).toBe("wheel");
    expect(k.told(slide(0,2,1500))).toBe("wheel");
  });
});

describe("a real mouse stays as it was",()=>{
  /** The very steps the wheel took before: nearer by exp(-delta × .0015), round nothing. */
  it("a wheel nears by the same share as before, and never turns",()=>{
    const {send,view,camera,eye}=desk([],640);
    view.fit(camera,false);
    const pitch=view.inclination,at=()=>eye().length();
    let far=at();
    for(let i=0;i<6;i++){
      send("wheel",slide(0,-100,1000+i*400,{wheelDeltaY:120}));
      expect(far/at()).toBeCloseTo(Math.exp(.15),2);
      far=at();
    }
    expect(view.inclination).toBe(pitch);
  });
  it.each([
    ["the wheel",[["wheel",slide(0,-100,1,{wheelDeltaY:120})],["wheel",slide(0,100,900,{wheelDeltaY:-120})],["wheel",slide(0,-300,1900,{wheelDeltaY:360})]]],
    ["a right drag",[["pointerdown",{button:2}],["pointermove",{clientX:560,clientY:470,buttons:2}],["pointerup",{button:2}]]],
    ["Space and drag",[["keydown",{code:"Space"}],["pointerdown",{}],["pointermove",{clientX:560,clientY:470,buttons:1}],["pointerup",{}]]],
  ] as [string,[string,object][]][])("%s gives the same picture whichever way two fingers are set",(_,steps)=>{
    const ends=[true,false].map(turn=>{
      setFingersTurn(turn);
      const {send,view,camera,group}=desk([],640);
      view.fit(camera,false);
      const first=pose(group);
      for(const [type,e] of steps)send(type,e);
      expect(pose(group)).not.toEqual(first);
      return pose(group);
    });
    expect(ends[0]).toEqual(ends[1]);
  });
});

describe("two fingers",()=>{
  const map=()=>{const d=desk([],640);d.view.fit(d.camera,false);return d;};
  it("turn and tip the view, and don't zoom",()=>{
    const {send,view,group}=map(),pitch=view.inclination,scale=group.scale.x,turned=group.quaternion.clone();
    const e=send("wheel",slide(-20,0,1000));
    expect(e.defaultPrevented).toBe(true);
    expect(group.quaternion.angleTo(turned)).toBeCloseTo(.14,3);
    expect(view.inclination).toBeCloseTo(pitch,6);
    send("wheel",slide(0,20,1016));
    expect(Math.abs(view.inclination-pitch)).toBeCloseTo(.12,3);
    expect(group.scale.x).toBeCloseTo(scale,6);
  });
  it("turn it the way a right drag does",()=>{
    const a=map(),b=map();
    a.send("wheel",slide(-30,18,1000));
    b.send("pointerdown",{button:2});b.send("pointermove",{clientX:530,clientY:482,buttons:2});b.send("pointerup",{button:2});
    pose(a.group).forEach((n,i)=>expect(n).toBeCloseTo(pose(b.group)[i],5));
  });
  it("move it with Space held",()=>{
    const {send,group}=map(),turned=group.quaternion.clone(),was=group.position.clone();
    send("keydown",{code:"Space"});
    send("wheel",slide(-20,0,1000));
    expect(group.position.x).toBeGreaterThan(was.x);
    expect(group.quaternion.angleTo(turned)).toBeLessThan(1e-6);
  });
  it("zoom when that is chosen, and spreading always zooms",()=>{
    const {send,group}=map();
    let scale=group.scale.x;
    send("wheel",slide(0,-6,1000,{ctrlKey:true}));
    expect(group.scale.x).toBeGreaterThan(scale);
    setFingersTurn(false);
    scale=group.scale.x;
    const turned=group.quaternion.clone();
    send("wheel",slide(0,-20,3000));
    expect(group.scale.x).toBeGreaterThan(scale);
    expect(group.quaternion.angleTo(turned)).toBeLessThan(1e-6);
  });
  it("spread over a panel enlarge neither the page nor the map, and a wheel with Ctrl there stays the browser's",()=>{
    const {send,group}=map(),was=pose(group),panel={target:{},ctrlKey:true};
    expect(send("wheel",slide(0,-2.5,1000,{...panel,wheelDeltaY:120})).defaultPrevented).toBe(true);
    expect(send("wheel",slide(0,-100,2000,{...panel,wheelDeltaY:120})).defaultPrevented).toBe(false);
    expect(send("wheel",slide(0,-12.5,3000,{...panel,wheelDeltaY:15})).defaultPrevented).toBe(false);
    expect(send("wheel",slide(0,3,4000,{target:{}})).defaultPrevented).toBe(false);
    expect(pose(group)).toEqual(was);
  });
  it("on foot a spread stays the browser's",()=>{
    const {send,view}=map();
    view.active=false;
    expect(send("wheel",slide(0,-2.5,1000,{target:{},ctrlKey:true,wheelDeltaY:120})).defaultPrevented).toBe(false);
  });
  it("go on turning when they slide on after spreading",()=>{
    const {send,group}=map();
    send("wheel",slide(0,-2.5,1000,{ctrlKey:true,wheelDeltaY:120}));
    const scale=group.scale.x,turned=group.quaternion.clone();
    send("wheel",slide(-20,0,1016));
    expect(group.scale.x).toBe(scale);
    expect(group.quaternion.angleTo(turned)).toBeCloseTo(.14,3);
  });
  it("belong to where they began",()=>{
    const {send,group}=map(),panel={target:{}},turned=group.quaternion.clone();
    send("wheel",slide(-10,0,1000));
    // The pointer is over a panel now: the view goes on, and the panel's list stays.
    expect(send("wheel",slide(-10,0,1016,panel)).defaultPrevented).toBe(true);
    expect(group.quaternion.angleTo(turned)).toBeCloseTo(.14,3);
    const was=pose(group);
    expect(send("wheel",slide(0,10,3000,panel)).defaultPrevented).toBe(false);
    send("wheel",slide(0,10,3016));
    expect(pose(group)).toEqual(was);
    // After a rest they are the map's.
    send("wheel",slide(0,-10,3400));
    expect(pose(group)).not.toEqual(was);
  });
  it("change places with a wheel after a short rest, either way round",()=>{
    const {send,group}=map(),scale=()=>group.scale.x;
    let was=scale();
    send("wheel",slide(0,-100,1000,{wheelDeltaY:120}));
    expect(scale()).toBeGreaterThan(was);
    was=scale();
    const turned=group.quaternion.clone();
    send("wheel",slide(-3,0,1300));
    expect(scale()).toBe(was);
    expect(group.quaternion.angleTo(turned)).toBeGreaterThan(.01);
    send("wheel",slide(0,-100,1600,{wheelDeltaY:120}));
    expect(scale()).toBeGreaterThan(was);
  });
  it("do nothing under a stroke",()=>{
    const {send,group,f}=map(),was=pose(group);
    f.building="mouse";
    send("wheel",slide(-20,5,1000));
    expect(pose(group)).toEqual(was);
  });
});

describe("the three movements",()=>{
  const map=()=>{const d=desk([],640);d.view.fit(d.camera,false);const begin=vi.fn();Object.assign(d.f,{begin,showBrush(){}});return {...d,begin,steer:d.f.steering};};
  it("a chosen one takes a plain drag, and no tool hears of it",()=>{
    const {send,group,f,begin,steer,view}=map();
    f.mode="raise";
    steer.keep("turn");
    const turned=group.quaternion.clone();
    send("pointerdown",{});send("pointermove",{clientX:540,buttons:1});send("pointerup",{});
    expect(group.quaternion.angleTo(turned)).toBeCloseTo(.28,3);
    send("dblclick",{});
    expect(view.active).toBe(true);
    expect(begin).not.toHaveBeenCalled();
    steer.keep(undefined);
    const was=pose(group);
    send("pointerdown",{});send("pointermove",{clientX:580,buttons:1});
    expect(pose(group)).toEqual(was);
    // Without it, the same press is the tool's.
    expect(begin).toHaveBeenCalled();
  });
  it("Escape ends it, and so does another tool",()=>{
    const {send,f,steer}=map();
    steer.keep("move");
    expect(steer.kept).toBe("move");
    expect(send("keydown",{code:"Escape"}).defaultPrevented).toBe(true);
    expect(steer.kept).toBeUndefined();
    expect(send("keydown",{code:"Escape"}).defaultPrevented).toBe(false);
    steer.keep("zoom");
    f.mode="dig";
    expect(steer.kept).toBeUndefined();
  });
  it("what one moves stays under the pointer",()=>{
    const {steer,group,camera}=map();
    steer.begin();
    const hit=(steer as unknown as {at:T.Vector3}).at.clone(),on=()=>group.localToWorld(hit.clone()).project(camera);
    const was=on();
    steer.by("move",100,-50);
    expect((on().x-was.x)*500).toBeCloseTo(100,0);
    expect((on().y-was.y)*500).toBeCloseTo(50,0);
  });
  it("zoom goes to what is chosen, and turning keeps it in its place",()=>{
    const {steer,group,camera,f}=map(),center=new T.Vector3(40,0,30);
    f.syncHandles=()=>{};
    Object.defineProperty(f.handles,"source",{value:{center},configurable:true});
    const on=()=>group.localToWorld(center.clone()).project(camera),far=()=>group.localToWorld(center.clone()).distanceTo(camera.position)/group.scale.x;
    steer.begin();
    const was=on(),first=far();
    steer.by("turn",60,20);
    expect(on().x).toBeCloseTo(was.x,4);
    expect(on().y).toBeCloseTo(was.y,4);
    steer.by("zoom",0,-50);
    expect(on().x).toBeCloseTo(was.x,3);
    expect(first/far()).toBeCloseTo(zoomed(0,-50),2);
  });
  it("isn't there on foot",()=>{
    const {steer,view}=map();
    view.active=false;
    steer.keep("turn");
    expect(steer.kept).toBeUndefined();
  });
});
