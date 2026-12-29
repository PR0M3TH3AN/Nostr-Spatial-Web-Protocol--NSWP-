import { make, sides, rake, turned, loop, facing, beam, type tools } from "./furniture-stock.js";
type Stock = ReturnType<typeof tools>;

// Behind the bar the centre bay stays open. The brass rail sits forward
// of the overhang so a seated guest can get a boot onto it.
function bar() {
  return make(({box,group})=>{
    for(const z of [-240,0,240]) box("Counter plank","Oak",5,0,1040,z,2600,60,240);
    box("Bullnose","Walnut",10,0,1038,376,2600,66,38);
    group();
    box("Front boards","Oak",2,0,533,232,2420,956,42);
    for(const x of [-1180,-394,394,1180]) {
      box("Stile","Walnut",4,x,505,266,92,1010,58);
      box("Capital","Walnut",4,x,936,270,128,53,94);
      box("Plinth","Walnut",4,x,77,271,124,154,94);
    }
    for(const y of [101,946]) box("Rail","Walnut",3,0,y,258,2440,128,51);
    for(const x of [-787,0,787]) box("Raised panel","Oak",7,x,520,257,630,627,20);
    for(const s of sides) {
      group();
      box("End panel","Walnut",4,1180*s,505,-32,80,1010,558);
      box("Inner shelf","Oak",3,0,s<0?97:564,-38,2282,44,492);
    }
    group();
    box("Foot rail","Old brass",13,0,189,440,2360,39,39);
    for(const x of [-1090,0,1090]) {
      box("Bracket","Iron",3,x,172,350,30,32,210);
      box("Plate","Iron",2,x,172,282,80,104,18);
    }
  });
}

function stool() {
  return make(({box,round,group})=>{
    box("Hollowed seat","Oak",0,0,737,0,382,56,382).edits=[turned(28,[
      [-500,4],[-500,448],[-340,497],[310,500],[500,470],[268,310],[173,4]])];
    round("Seat band","Walnut",0,700,0,335,24);
    for(const s of sides) {
      group();
      for(const t of sides) {
        rake(box("Leg","Walnut",5,s*103,347,t*103,47,694,47),s*59,t*59,-1);
        box("Iron shoe","Iron",4,s*161,18,t*161,53,36,53);
      }
      box("Foot rest","Oak",5,0,228,s*143,285,39,37);
      box("Cross rail","Oak",4,s*140,267,0,35,35,282);
      box("Apron","Oak",3,0,666,s*104,209,56,32);
      box("Apron","Oak",3,104*s,666,0,32,56,209);
    }
  });
}

// A stave is a bent strip of oak. Its narrower end follows the head,
// with a small return along each edge to catch the light at the seam.
function barrel() {
  return make(({box,round,group})=>{
    round("Lower head","Walnut",0,22,0,507,37);
    round("Upper head","Oak",0,846,0,517,28);
    group();
    const profile = [[-500,394],[-290,459],[0,500],[290,459],[500,394]];
    for(let i=0;i<18;i++) {
      const points:number[]=[], faces:number[]=[];
      for (const [y,r] of profile) {
        const k=points.length/3;
        for(const [angle,dr] of [[-10,-7],[-9,0],[9,0],[10,-7]]) {
          const a=(angle+20*i)*Math.PI/180;
          points.push(Math.round((r+dr)*Math.sin(a)),y,Math.round((r+dr)*Math.cos(a)));
        }
        if(k) for(let j=k-4;j<k-1;j++) faces.push(j,j+1,j+5,j+4);
      }
      const p=box("Stave","Oak",0,0,430,0,650,860,650);
      p.edits=[["Mesh",20,...points,...faces]];
    }
    group();
    for(const s of sides) for(const [dy,diameter] of [[375,550],[176,621]]) {
      const band=box("Hoop","Iron",0,0,430+s*dy,0,diameter,56,diameter);
      const r=s*7;
      band.edits=[turned(18,[[-500,463+r],[-500,501+r],[500,501-r],[500,463-r]])];
    }
    box("Bung","Walnut",2,125,861,0,51,15,51);
  });
}

function tankard() {
  return make(({box,round,group})=>{
    round("Pewter foot","Steel",0,3,0,112,6);
    box("Tankard","Steel",0,0,78,0,110,148,110).edits=[turned(18,[
      [-500,7],[-500,490],[-420,493],[-378,453],[388,390],[423,422],
      [500,424],[500,367],[382,361],[-401,423],[-401,5]])];
    for(const y of [33,118]) {
      const diameter=y===33?101:93;
      box("Raised band","Old brass",0,0,y,0,diameter,5,diameter).edits=[
        turned(18,[[-500,468],[-500,500],[500,500],[500,468]])];
    }
    group();
    // A half bow ends in the two turned sockets, clear of the cup inside.
    box("Handle","Old brass",0,56,76,0,94,100,15).edits=[loop(32,8,76,"right")];
    for(const s of sides) {
      const lug=box("Handle socket","Old brass",0,s<0?54:50,76+s*42,0,27,27,s<0?15:23);
      lug.yaw=90;
      lug.edits=[facing(12,[[-500,500],[-260,500],[105,348],[425,348],[500,267],[500,6]])];
    }
  });
}

function vessel({box,group}:Stock,x:number,y:number,h:number,w:number,n:number) {
  group();
  const neck=Math.round(w*.32);
  box("Bottle","Enamel",0,x,y+h/2,0,w,h,w).edits=[turned(n,[
    [-500,7],[-500,454],[-452,500],[125,500],[184,450],[277,170],
    [438,170],[444,232],[490,232],[500,198],[500,124]])];
  box("Stopper","Oak",0,x,y+h+4,0,neck,16,neck).edits=[
    turned(n,[[-500,414],[254,500],[500,422],[500,7]])];
}

function bottle() {
  return make(stock=>{
    stock.glaze({color:0x1d5446,rough:21});
    vessel(stock,0,0,302,86,18);
    stock.round("Paper label","Linen",0,114,0,87,85);
    stock.box("Seal","Old brass",0,0,129,44,36,36,4).edits=[facing(14,[[-500,500],[500,500],[500,5]])];
    stock.box("Neck ring","Old brass",0,0,276,0,34,5,34).edits=[
      turned(18,[[-500,408],[-260,500],[260,500],[500,408]])];
  });
}

function bottles() {
  return make(stock=>{
    const {box}=stock;
    stock.glaze({color:0x234c3d,rough:24});
    box("Back","Walnut",0,0,186,-95,992,372,24);
    box("Shelf","Oak",3,0,48,0,1040,34,186);
    for(const s of sides) box("Bracket","Walnut",2,476*s,124,0,37,236,180);
    box("Gallery","Old brass",0,0,126,76,952,17,14);
    for(const [x,h,w] of [[-377,272,76],[-258,210,90],[-132,238,83],[92,264,74],[205,264,74],[362,198,105]])
      vessel(stock,x,65,h,w,8);
  });
}

function lantern() {
  return make(stock=>{
    const {box,group}=stock;
    box("Base","Iron",5,0,18,0,196,36,196);
    box("Chimney","Glass",3,0,168,0,153,266,153);
    box("Candle","Linen",4,0,88,0,57,112,57);
    box("Flame","Amber",0,0,183,0,39,81,39).edits=[turned(10,[[-500,80],[-252,500],[40,365],[500,8]])];
    group();
    for(const s of sides) for(const t of sides) box("Post","Iron",2,79*s,170,79*t,16,282,16);
    box("Eaves","Iron",4,0,311,0,219,23,219);
    const lid=box("Hood","Iron",0,0,363,0,219,84,219);
    lid.edits=[turned(4,[[-500,706],[500,242]])]; lid.yaw=45;
    box("Vent","Old brass",4,0,421,0,81,36,81);
    box("Bail","Iron",0,0,464,0,82,83,13).edits=[loop(16,5,62)];
    group();
    box("Wall plate","Iron",4,0,362,-175,82,298,19);
    for(const y of [246,480]) box("Stud","Old brass",3,0,y,-163,21,21,12);
    box("Arm","Iron",3,0,500,-80,26,18,190);
    beam(stock,"Brace","Iron",[0,367,-169],[0,496,-51],19);
  });
}

function chandelier() {
  return make(stock=>{
    const {box,group,round}=stock;
    const hoop=box("Iron crown","Iron",0,0,40,0,910,80,910);
    hoop.edits=[turned(24,[[-500,468],[-500,500],[500,500],[500,468],[-500,468+1]])];
    round("Ceiling boss","Iron",0,850,0,121,49);
    box("Pendant","Iron",3,0,746,0,27,206,27);
    box("Knot","Old brass",4,0,656,0,64,61,64);
    for(let i=0;i<6;i++){
      group();
      const a=i*Math.PI/3, x=Math.round(439*Math.sin(a)), z=Math.round(439*Math.cos(a));
      if(i%2===0) beam(stock,"Suspension","Iron",[x,37,z],[0,659,0],16);
      box("Drip tray","Iron",0,x,87,z,112,14,112).edits=[turned(10,[[-500,7],[-500,500],[500,500],[500,4]])];
      const h=136+(i*41)%69;
      box("Wax","Linen",0,x,93+Math.floor(h/2),z,51,h,51).edits=[turned(9,[[-500,500],[500,500],[500,6]])];
      box("Flame","Amber",0,x,92+h+30,z,32,62,32).edits=[turned(7,[[-500,90],[-180,500],[500,5]])];
    }
  });
}

function sign() {
  return make(({box,group})=>{
    for(let i=0;i<3;i++) box("Sign board","Oak",4,0,78+i*152,0,803,154,55);
    for(const s of sides) {
      group();
      box("Strap","Iron",2,327*s,231,0,45,462,68);
      for(const y of [42,417])box("Rivet","Old brass",3,327*s,y,34,22,22,12);
      box("Hanger","Iron",0,327*s,534,0,24,152,24);
      box("Eye","Iron",0,327*s,596,0,81,96,23).edits=[loop(12,4,69)];
    }
    group();
    box("Bracket","Iron",4,0,622,0,1026,33,38);
    box("Wall plate","Iron",4,-523,586,0,34,212,118);
    // A raised golden cup on both faces.
    for(const s of sides) {
      const z=32*s;
      box("Bowl","Brass",0,0,289,z,244,170,15).edits=[turned(4,[[-500,243],[500,687],[500,6]])];
      // A shallow relief faces the road from either direction.
      box("Stem","Brass",2,0,164,z,37,91,14);
      box("Base","Brass",3,0,114,z,144,23,14);
      box("Lip","Brass",2,0,375,z,275,18,14);
    }
  });
}

function trestles(seat:boolean) {
  return make(stock=>{
    const {box,group}=stock;
    const y=seat?428:724, span=seat?778:886, width=seat?350:860;
    const n=seat?2:5;
    for(let i=0;i<n;i++) box("Top plank","Oak",4,0,y+24,Math.round((i-(n-1)/2)*width/n),seat?2060:2310,48,width/n);
    for(const s of sides) {
      group();
      const x=span*s;
      box("Shoe","Walnut",7,x,39,0,131,78,width-38);
      box("Bearer","Walnut",5,x,y-31,0,104,62,width-29);
      box("Pier","Walnut",5,x,y/2,0,94,y-62,seat?148:209);
      for(const t of sides) beam(stock,"Brace","Oak",[x,y-233,45*t],[x,y-48,(seat?118:316)*t],70,53);
      box("Key","Oak",3,x+94*s,185,0,38,173,33);
    }
    group();
    box("Long stretcher","Oak",3,0,186,0,2*span+271,96,68);
  });
}
export const tavern = {bar,stool,barrel,tankard,bottle,bottles,lantern,chandelier,sign,bench:()=>trestles(true),trestle:()=>trestles(false)};
