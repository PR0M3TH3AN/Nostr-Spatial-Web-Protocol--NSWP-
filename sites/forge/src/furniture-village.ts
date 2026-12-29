import { beam, make, sides, turned, type tools } from "./furniture-stock.js";

function rail(gate:boolean) {
  return make(stock=>{
    const {box,group}=stock, span=gate?665:960;
    for(const s of sides) {
      group();
      const x=span*s;
      box("Post","Walnut",6,x,550,0,122,1100,122);
      box("Cap","Oak",6,x,1117,0,146,38,146);
      box("Collar","Iron",2,x,1048,0,127,41,127);
      box("Rail","Oak",4,0,563+s*284,0,2*span-(gate?160:112),115,69);
    }
    group();
    if(gate) {
      for(let i=-4;i<=4;i++) box("Pale","Oak",4,i*130,557,52,114,828,40);
      beam(stock,"Brace","Walnut",[-551,326,0],[551,796,0],54,93);
      for(const y of [278,848]) {
        box("Hinge","Iron",2,-512,y,78,343,50,15);
        box("Pin","Iron",3,-609,y,70,27,88,30);
        box("Stud","Old brass",3,-378,y,87,18,18,13);
      }
      box("Latch","Iron",3,576,786,85,240,26,34);
      box("Catch","Iron",3,661,764,70,21,77,74);
      box("Grip","Iron",4,520,801,115,26,89,28);
    } else {
      for(const s of sides) for(const y of [279,847])
        box("Peg","Oak",3,s*span,y,63,34,34,20);
      beam(stock,"Brace","Oak",[-905,318,-16],[905,807,-16],41,79);
    }
  });
}

// Each stone is a separate wedge. Alternate the courses to bridge joints.
function course(stock:ReturnType<typeof tools>, row:number) {
  const cap=row===3;
  stock.group();
  for(let i=0;i<12;i++) {
    const a=(i*30+(row%2)*15)*Math.PI/180;
    const stone=stock.box("Stone","Concrete",0,Math.round(614*Math.sin(a)),row*196+(cap?54:98),
      Math.round(614*Math.cos(a)),cap?401:390,cap?108:196,cap?296:240);
    stone.yaw=i*30+(row%2)*15;
    // Widen the outer edge, with the same radial joint at each end.
    stone.edits=[["Mesh",8,-310,-500,-500,310,-500,-500,310,500,-500,-310,500,-500,
      -500,-500,500,500,-500,500,500,500,500,-500,500,500,
      0,3,2,1,4,5,6,7,0,4,7,3,1,2,6,5,3,7,6,2,0,1,5,4]];
  }
}

function well() {
  return make(stock=>{
    const {box,group}=stock;
    for(let row=0;row<4;row++) course(stock,row);
    for(const s of sides) {
      group();
      box("Upright","Walnut",5,s*609,1460,0,127,1540,133);
      box("Bearing","Iron",3,s*609,1312,0,144,142,147);
      beam(stock,"Pitch","Oak",[0,2304,0],[0,1980,790*s],1860,64);
      box("Fascia","Walnut",3,0,1967,s*790,1870,97,44);
      beam(stock,"Knee","Oak",[s*612,1810,0],[s*612,2085,s*479],79);
    }
    group();
    box("Ridge","Walnut",4,0,2290,0,1890,116,94);
    box("Windlass","Oak",12,105,1310,0,1660,96,96);
    for(let i=-3;i<=3;i++)box("Coil","Linen",0,25*i,1310,0,22,127,127);
    box("Crank","Iron",3,876,1187,0,38,293,55);
    box("Handle","Walnut",6,951,1058,0,176,43,43);
    box("Rope","Linen",0,0,1063,51,18,502,18);
    box("Bucket","Oak",0,0,705,51,293,254,293).edits=[turned(12,[
      [-500,4],[-500,390],[500,500],[500,451],[-425,341],[-425,4]])];
    box("Rim","Iron",0,0,819,51,302,28,302).edits=[turned(12,[
      [-500,450],[-500,500],[500,500],[500,450]])];
    box("Bail","Iron",0,0,836,51,301,20,19);
  });
}

function cart() {
  return make(stock=>{
    const {box,group}=stock;
    for(let i=-2;i<=2;i++) box("Floor","Oak",0,i*157,467,0,157,42,1140);
    for(const s of sides) {
      group();
      for(const y of [557,707,857]) box("Side","Oak",0,s*389,y,0,37,131,1148);
      for(const t of sides) box("Stake","Walnut",0,s*415,656,t*482,44,567,66);
      box("Shaft","Walnut",5,s*288,407,609,63,82,2240);
      box("Rest","Walnut",0,s*289,184,521,62,368,72);
      box("Grip","Oak",5,s*288,407,1812,55,61,177);
    }
    group();
    box("Tailboard","Oak",3,0,690,-554,743,426,44);
    box("Axle","Iron",3,0,355,-94,1204,71,71);
    for(const s of sides) {
      group();
      const x=s*516;
      // Turn the wheel axis onto X.
      const rim=(name:string,d:number,w:number,r:number)=>{
        const p=box(name,name==="Tyre"?"Iron":"Walnut",0,x,355,-94,w,d,d);
        const op=turned(24,[[-500,r],[-500,500],[500,500],[500,r],[-500,r+1]]);
        if(op[0]==="Mesh")for(let i=2;i<2+3*op[1];i+=3)[op[i],op[i+1]]=[op[i+1],-Number(op[i])];
        p.edits=[op];
      };
      rim("Tyre",710,72,475);
      rim("Felloe",679,70,432);
      box("Hub","Oak",5,x,355,-94,147,118,118);
      for(let i=0;i<5;i++) {
        const z=Math.round(306*Math.cos(i*Math.PI/5)), y=Math.round(306*Math.sin(i*Math.PI/5));
        beam(stock,"Spoke","Oak",[x,355-y,-94-z],[x,355+y,-94+z],35);
      }
    }
  });
}
export const village = {fence:()=>rail(false),gate:()=>rail(true),well,cart};
