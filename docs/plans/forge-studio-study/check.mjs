import { readFileSync as read } from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const html=read('Tidekeeper.html','utf8')
assert(!/@[A-Z]+@/.test(html))
const script=html.split('<script>')[1].split('</script>')[0]
for(const [i,k] of ['preview','color','UV'].entries()){
 const img=[...html.matchAll(/base64,([^"]+)"/g)][i][1]
 assert.deepEqual(Buffer.from(img,'base64'),read('Tidekeeper-'+k+'.png'))
}
const elements={}
const pixels={}
function canvas(id,width,height){
 const rect={left:51,top:22,width:width*.57,height:height*.57}
 const p=new Uint8ClampedArray(width*height*4)
 return {id,width,height,setPointerCapture(){},getBoundingClientRect:()=>rect,getContext:()=>({
    createImageData:()=>({data:p}),clearRect(){p.fill(0)},putImageData(){pixels[id]=p},
    drawImage(img,x,y,w,h,...dest){assert((img.naturalWidth||img.width)===1024);assert(x>=0&&y>=0&&x+w<=1024&&y+h<=1024);assert(dest.every(Number.isFinite))}})}
}
const crops=[0,1,2].map(i=>canvas('cut'+i,440,224))
for(const key of ['brush','undo','save','hint','color','size','count','wire','paint','guide','part','reset','cuts'])elements[key]={naturalWidth:1024,querySelectorAll:()=>crops}
elements.part.value='-1'
const options=[]
elements.part.add=p=>options.push(p)
elements.color.value='#135afe'
elements.size.value='3'
elements.sheetInk=canvas('sheetInk',1024,1024)
elements.modelInk=canvas('modelInk',1280,840)
elements.sheet=canvas('sheet',1024,1024)
elements.model=canvas('model',1280,840)
const context=vm.createContext({atob,TextEncoder,requestAnimationFrame:f=>f(),document:{body:{classList:{toggle(){}}},getElementById:id=>elements[id]},Option:function(n,i){this.name=n;this.id=i}})
vm.runInContext(script+';globalThis.desc=data;globalThis.hits=[maps.sheet,maps.model];globalThis.ink={modelInk,sheetInk,address,editedFile}',context)
assert.equal(options.length,29)
assert(elements.cuts.hidden)
const {parts,charts}=context.desc
for(let i=0;i<charts.length;i++){
 const a=charts[i]
 for(const b of charts.slice(i+1))assert(a.x+a.pw<=b.x||b.x+b.pw<=a.x||a.y+a.ph<=b.y||b.y+b.ph<=a.y)
}
function check(id){
 assert.equal(elements.part.value,String(id))
 assert.equal(elements.count.textContent,parts[id].name+' · '+parts[id].count+' triangles · 3 islands')
 assert(!elements.cuts.hidden)
}
for(const [k,key] of ['sheet','model'].entries()){
 const map=context.hits[k],p=elements[key],{left,top}=p.getBoundingClientRect()
 const spots=new Map()
 map.forEach((v,i)=>{if(v)spots.set(k?charts[v-1].id:v-1,i)})
 console.log(key,spots.size)
 assert.equal(spots.size,k?29:87)
 for(const [keyID,i] of spots){
   const id=k?keyID:charts[keyID].id
   p.onclick({clientX:left+.57*(i%p.width+.5),clientY:top+.57*(Math.floor(i/p.width)+.5)})
   check(id)
   assert.equal(pixels[key][4*i+3],0)
   assert.equal(pixels[key][3],127)
 }
}
elements.wire.checked=true
elements.wire.onchange()
assert(elements.paint.hidden&&!elements.guide.hidden)
elements.part.value='16'
elements.part.onchange()
check(16)
assert.equal(parts[16].name,'Compass dial')
elements.reset.onclick()
assert(elements.cuts.hidden)
assert.equal(elements.part.value,'-1')
console.log('PASS. Packed rectangles, embedded PNGs, pick by island and by part, filter, UV guide and reset')
const [sheet,model]=context.hits
const {modelInk,sheetInk,address,editedFile}=context.ink
const chart=charts.findIndex(c=>c.where==='face'&&parts[c.id].name==='Right pennant')+1
assert(chart>0)
let i=model.indexOf(chart,1280*490)
assert(i>0)
const j=address[i]
assert.equal(sheet[j],chart)
function event(key,pos){
 const p=elements[key]
 return {pointerId:4,button:0,clientX:51+.57*(pos%p.width+.5),clientY:22+.57*(Math.floor(pos/p.width)+.5),preventDefault(){}}
}
const incoming=event('model',i)
elements.brush.checked=true
elements.brush.onchange()
elements.model.onpointerdown(incoming)
elements.model.onpointermove(event('model',i+1280*3))
elements.model.onpointermove(event('model',model.indexOf(chart-1)))
elements.model.onpointerup(incoming)
assert(!elements.save.disabled)
function testStroke(){
 assert(sheetInk.color[j]!==0)
 assert.equal(modelInk.color[i],sheetInk.color[j])
 assert.deepEqual([...new Uint8Array(sheetInk.color.buffer,4*j,4)],[19,90,254,255])
 const c=charts[chart-1]
 let n=0
 for(let k=0;k<sheet.length;k++)if(sheetInk.color[k]){
   const x=k%1024,y=Math.floor(k/1024)
   assert(x>=c.x&&x<c.x+c.pw&&y>=c.y&&y<c.y+c.ph)
   n++
 }
 assert(n>10)
 for(let k=0;k<model.length;k++)if(modelInk.color[k])assert.equal(model[k],chart)
 console.log('Only the front of the right pennant changed, texels',n)
}
testStroke()
elements.undo.onclick()
assert(sheetInk.color.every(v=>v===0)&&modelInk.color.every(v=>v===0))
const at=event('sheet',j)
elements.sheet.onpointerdown(at)
elements.sheet.onpointercancel(at)
assert(sheetInk.color.every(v=>v===0)&&modelInk.color.every(v=>v===0))
elements.sheet.onpointerdown(at)
elements.sheet.onpointerup(at)
testStroke()
assert.deepEqual(Buffer.from(editedFile(read('Tidekeeper-color.png'))),read('Tidekeeper.glb'))
const variant=Buffer.from(editedFile(read('Tidekeeper-UV.png')))
assert.equal(variant.length,variant.readUInt32LE(8))
assert.equal(variant.length%4,0)
const jsonN=variant.readUInt32LE(12),doc=JSON.parse(variant.subarray(20,20+jsonN))
const {byteLength,byteOffset}=doc.bufferViews.at(-1)
const bin=variant.subarray(28+jsonN)
assert.equal(bin.length,doc.buffers[0].byteLength)
assert.deepEqual(bin.subarray(byteOffset,byteOffset+byteLength),read('Tidekeeper-UV.png'))
console.log('PASS. Paint projection both ways, isolation, undo, cancellation, identical GLB round trip and resized PNG')
