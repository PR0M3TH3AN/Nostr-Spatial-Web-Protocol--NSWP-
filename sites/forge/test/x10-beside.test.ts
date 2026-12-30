import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
// @ts-expect-error Build script.
import { prepareX10, joinX10 } from "../x10-beside.mjs";

it("joins a visit without changing the live index, assets, header order, rewrites or build ID",()=>{
  mkdirSync(".shots",{recursive:true});
  const base=mkdtempSync(".shots/x10-join-"), live=join(base,"live"), folder=join(base,"try","x10"), out=join(base,"joined");
  for(const dir of [live,folder])mkdirSync(dir,{recursive:true});
  const old={headers:[{source:"/(.*)",headers:[{key:"A",value:"1"}]},{source:"/b",headers:[]}],rewrites:[{source:"/map",destination:"/index.html"}]};
  writeFileSync(join(live,"vercel.json"),JSON.stringify(old));
  for(const file of ["index.html","app.js","nswp-build.json"]) writeFileSync(join(live,file),"old "+file);
  for(const file of ["app.js","tour-guard.json","nswp-build.json"]) writeFileSync(join(folder,file),"new "+file);
  const html='<script type="module" src="./saving-door.js?v=abc"></script>\n<script type="module" src="./app.js?v=def"></script>';
  writeFileSync(join(folder,"index.html"),html);
  const extra=prepareX10(folder,[...old.headers.slice(0,1),{source:"/chunks/(ABC\\.js|DEF\\.js)",headers:[]}]);
  expect(readFileSync(join(folder,"index.html"),"utf8")).toBe('<script type="module" src="./x10-door.js"></script>');
  const entry=readFileSync(join(folder,"x10-door.js"),"utf8");
  expect(entry.indexOf("localStorage")).toBeGreaterThan(0);
  expect(entry.indexOf("await import")).toBeGreaterThan(entry.indexOf("localStorage"));
  expect(extra.map((r:any)=>r.source)).toEqual(["/x10/(.*)","/x10/chunks/(ABC\\.js|DEF\\.js)"]);
  expect(joinX10(live,folder,out)).toMatchObject({live:3,x10:5});
  const joined=JSON.parse(readFileSync(join(out,"vercel.json"),"utf8"));
  expect(joined).toEqual({...old,headers:[...old.headers,...extra]});
  for(const file of ["index.html","app.js","nswp-build.json"])expect(readFileSync(join(out,file),"utf8")).toBe("old "+file);
  expect(()=>joinX10(live,folder,out)).toThrow();
  expect(()=>joinX10(out,folder,join(base,"nested"))).toThrow();
  expect(()=>joinX10(live,folder,join(live,"nested"))).toThrow();
  writeFileSync(join(folder,"..","vercel.json"),JSON.stringify({headers:[...extra,...old.headers]}));
  expect(()=>joinX10(live,folder,join(base,"bad"))).toThrow(/under/);
});
