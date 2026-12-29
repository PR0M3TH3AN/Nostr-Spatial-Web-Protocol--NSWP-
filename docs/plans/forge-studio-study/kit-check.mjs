import {readFileSync} from 'node:fs'
import {readGlb,measureGlb} from '../../../packages/core/src/glb.ts'
import {makeItem} from '../../../packages/core/src/make-item.ts'
import assert from 'node:assert/strict'
const b=readFileSync('Tidekeeper.glb')
const read=readGlb(b)
console.log(read,measureGlb(b)?.size)
assert(read.ok)
const made=makeItem(b,{title:"Tidekeeper",kind:"placed",d:"tidekeeper-study"})
console.log(made.ok?['placed',made.size]:made.words)
assert(made.ok)
const jsonSize=b.readUInt32LE(12)
const g=JSON.parse(b.subarray(20,20+jsonSize).toString())
const bin=b.subarray(jsonSize+28)
const ab=i=>{const view=g.bufferViews[i]; return bin.subarray(view.byteOffset,view.byteOffset+view.byteLength)}
assert.deepEqual(ab(4),readFileSync('Tidekeeper-color.png'))
const uv=new Float32Array(Uint8Array.from(ab(2)).buffer)
const points=new Float32Array(Uint8Array.from(ab(0)).buffer), normals=new Float32Array(Uint8Array.from(ab(1)).buffer)
const idx=new Uint16Array(Uint8Array.from(ab(3)).buffer)
assert(uv.every(f=>f>=0&&f<=1))
assert(points.every(Number.isFinite)&&normals.every(Number.isFinite))
assert(idx.every(i=>i<uv.length/2))
assert.equal(points.length,uv.length/2*3)
assert.equal(points.length,normals.length)
for(let i=0;i<normals.length;i+=3)assert(Math.abs(Math.hypot(...normals.slice(i,i+3))-1)<1e-5)
console.log("PASS. GLB item, counts, image identity, normals, indices and UV range")
