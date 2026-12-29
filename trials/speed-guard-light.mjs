// Exact RGBA transfer size over one period of the guard room's failing bulb.
// node --import tsx trials/speed-guard-light.mjs
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {readPlace} from "../sites/forge/src/place-file.ts";
import {PlaceLight} from "../sites/forge/src/place-light.ts";
import {flickerLevel} from "../sites/forge/src/flicker.ts";
import assert from "node:assert/strict";
const place=new PlaceLight();
place.watch(new EventTarget());
place.add(readPlace(gunzipSync(readFileSync("sites/forge/places/guard-evening.light"))));
place.show("evening");
const t=place.uniforms.fgPlaceBook.value;
const source=t.image.data, sent=source.slice();
t.onUpdate?.(t);
let bytes=0,updates=0,changed=0;
for(let i=0;i<864;i++){
  const old=t.version;
  place.level({x:4,y:2.25,z:6},flickerLevel("tube",i/72,"gentle",""));
  place.send();
  if(t.version===old)continue;
  updates++;
  for(let j=0;j<source.length;j++)changed+=+(sent[j]!==source[j]);
  for(const {start,count} of t.updateRanges.length?t.updateRanges:[{start:0,count:source.length}]){
    sent.set(source.subarray(start,start+count),start);
    bytes+=4*count;
  }
  t.clearUpdateRanges();
  t.onUpdate?.(t);
  assert.deepEqual(sent,source);
}
console.log({initial:source.byteLength,updates,changed,bytes});
