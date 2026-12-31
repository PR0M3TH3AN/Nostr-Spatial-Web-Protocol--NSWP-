import { expect, it, vi } from "vitest";
import { terrainPressure, configureEyes, paceFor, packetLimit, paceSummary, profileLine } from "../src/quest-budget.js";

it("reserves experimental paths for the test build and recognizes only explicit profiles",()=>{
  expect(paceFor(false,"?pace=fast","full")).toBe("full");
  expect(paceFor(false,"?pace=full","72")).toBe("72");
  expect(paceFor(true,"?pace=fast","full")).toBe("fast");
  expect(paceFor(true,"?pace=native","full")).toBe("native");
  expect(paceFor(true,"?pace=full","72")).toBe("full");
  for(const q of ["?pace=0","?pace=FAST","?pace=72&pace=fast","?costs=short"])
    expect(paceFor(true,q,"full")).toBe("full");
});
it("asks before session start and reports actual resolution even when a browser ignores the request",()=>{
  const xr={isPresenting:false,setFramebufferScaleFactor:vi.fn()};
  configureEyes(xr,"full");configureEyes(xr,"native");
  expect(xr.setFramebufferScaleFactor).not.toHaveBeenCalled();
  configureEyes(xr,"72");configureEyes(xr,"fast");
  xr.isPresenting=true;configureEyes(xr,"72");
  expect(xr.setFramebufferScaleFactor.mock.calls).toEqual([[.75],[.6]]);
  expect(profileLine("72",1680,1760)).toContain("1680 × 1760");
  expect(profileLine("72",null,null)).not.toContain("1260");
});
it("keeps small worlds small and bounds added index and vertex storage",()=>{
  const mb=1024*1024;
  expect(packetLimit(12*mb,mb,false)).toBe(Math.floor(12*mb*.145)-mb);
  expect(packetLimit(mb,0,true)).toBeLessThanOrEqual(mb);
  expect(packetLimit(12*mb,mb,true)).toBeGreaterThan(6*mb);
  expect(packetLimit(1024*mb,mb,true)).toBeLessThanOrEqual(8*mb);
  expect(packetLimit(1024,mb,true)).toBe(0);
});
it("counts slow callbacks, never treats an average alone as sustained presentation",()=>{
  expect(paceSummary([{fps:72},{fps:73,tail:{p95:24}},{fps:72,tail:{p95:13.88}},{fps:40,tail:{p95:14}}])).toContain("1 of 4");
  expect(paceSummary([])).toContain("No");
});
it("adapts measured far cuts to resolution only for VR play",()=>{
  expect(terrainPressure(0,true,"72")).toBeCloseTo(1.786,2);
  expect(terrainPressure(0,true,"fast")).toBe(2);
  expect(terrainPressure(2,true,"72")).toBe(2);
  expect(terrainPressure(1,false,"fast")).toBe(1);
  expect(terrainPressure(0,true,"native")).toBe(0);
});
it("keeps the extra resolution probes explicit and out of running sessions",()=>{
  for(const [key,scale] of [["half",.5],["stress",.4]] as const){
    const address="?pace="+key;
    expect(paceFor(false,address,"full")).toBe("full");
    expect(paceFor(true,address,"full")).toBe(key);
    expect(paceFor(true,address+"&pace=fast","full")).toBe("full");
    const xr={isPresenting:false,setFramebufferScaleFactor:vi.fn()};
    configureEyes(xr,key);
    xr.isPresenting=true;
    configureEyes(xr,key);
    expect(xr.setFramebufferScaleFactor.mock.calls).toEqual([[scale]]);
    expect(profileLine(key,1680,1760)).toContain("1680 × 1760");
    expect(terrainPressure(0,true,key)).toBe(2);
  }
});
