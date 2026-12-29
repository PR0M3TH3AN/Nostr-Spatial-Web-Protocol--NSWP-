import { beam, facing, loop, make, rake, sewn, sides, turned } from "./furniture-stock.js";

function signpost() {
  return make(stock=>{
    const {box,group}=stock;
    box("Post","Walnut",7,0,1140,0,144,2280,144);
    box("Cap","Oak",6,0,2290,0,202,46,202);
    const cap=box("Pyramid","Walnut",0,0,2357,0,191,93,191);
    cap.edits=[turned(4,[[-500,707],[500,6]])];
    cap.yaw=45;
    box("Ferrule","Iron",3,0,111,0,155,222,155);
    for(const s of sides){
      group();
      const y=1780+s*199;
      // The boards are cut to a point through their full thickness.
      const board=box("Wayboard","Oak",0,s*307,y,97,980,275,52);
      sewn(board,3,3,(i,j,back)=>{
        const edge=j===1?500:352;
        return [i===1?0:i===0?(s===1?-500:-edge):(s===1?edge:500),(j-1)*500,back?-500:500];
      });
      for(const dy of [-72,72]) box("Spike","Iron",5,0,y+dy,127,35,35,18);
      for(const t of sides) {
        beam(stock,"Pointer","Walnut",[s*557,y+t*83,129+t],[s*654,y,129+t],16,31);
        box("Strap","Iron",0,s*150,y+t*98,124,25,78,10);
      }
      // A roof over a door and a tankard are legible without text.
      const x=340*s;
      if(s>0) {
        for(const t of sides) {
          beam(stock,"Roof","Iron",[x+106*t,y+7,132],[x,y+91,132],18,36);
          box("Wall","Iron",0,x+52*t,y-32,132,47,111,18);
        }
        box("Lintel","Iron",0,x,y+14,132,82,43,18);
      } else {
        box("Cup","Iron",3,x,y-9,133,122,141,23);
        box("Lip","Iron",2,x,y+72,133,141,17,23);
        box("Ear","Iron",0,x+66,y+4,131,96,107,16).edits=[loop(12,4,104)];
      }
    }
  });
}

function streetlamp() {
  return make(stock=>{
    const {box,group}=stock;
    box("Stone foot","Concrete",10,0,50,0,417,100,417);
    box("Cast base","Iron",0,0,420,0,347,652,347).edits=[turned(16,[
      [-500,488],[-451,500],[-382,479],[-342,383],[-251,307],[245,295],[328,302],[412,202],[500,172]])];
    box("Column","Iron",0,0,1454,0,125,1456,125).edits=[turned(12,[
      [-500,483],[397,371],[431,500],[464,475],[500,453]])];
    for(const y of [625,2071]) {
      const w=y<700?208:146;
      box("Collar","Old brass",0,0,y,0,w,53,w).edits=[
        turned(14,[[-500,319],[-350,500],[230,500],[500,325]])];
    }
    group();
    box("Ladder rest","Iron",9,0,1975,0,651,43,43);
    for(const s of sides) box("Button","Old brass",9,312*s,1975,0,47,60,61);
    box("Sill","Iron",8,0,2191,0,337,59,337);
    const glass=box("Glass","Glass",0,0,2440,0,399,458,399);
    glass.edits=[turned(4,[[-500,525],[500,707]])];
    glass.yaw=45;
    box("Burner","Old brass",5,0,2241,0,131,64,131);
    box("Mantle","Amber",0,0,2400,0,161,276,161).edits=[
      turned(12,[[-500,301],[-117,500],[248,463],[500,8]])];
    for(const s of sides) for(const t of sides)
      rake(box("Glazing bar","Iron",0,s*148,2438,t*148,35,460,35),s*52,t*52);
    box("Cornice","Iron",7,0,2674,0,495,55,495);
    const hood=box("Hood","Iron",0,0,2784,0,472,168,472);
    hood.edits=[turned(4,[[-500,707],[500,176]])];
    hood.yaw=45;
    box("Finial","Old brass",0,0,2922,0,143,125,143).edits=[
      turned(12,[[-500,438],[-305,499],[-92,263],[141,291],[500,4]])];
  });
}

function stall() {
  return make(stock=>{
    const {box,group,glaze}=stock;
    glaze({color:0xa43c20,rough:68});
    for(const s of sides) {
      group();
      for(const t of sides) {
        const h=t===1?1982:2320;
        box("Upright","Walnut",0,1011*s,h/2,t*439,80,h,80);
        beam(stock,"Knee","Oak",[1011*s,1540,t*439],[1011*s,1840,t*134],53);
      }
      box("Bearer","Walnut",0,0,1840,s*438,2052,93,65);
      box("Counter rail","Walnut",0,0,796,s*418,2206,144,48);
      beam(stock,"Rafter","Oak",[s*1011,2417,-620],[s*1011,2089,0],63,61);
      beam(stock,"Rafter","Oak",[s*1011,2091,-12],[s*1011,1959,577],61,61);
    }
    group();
    box("Roller","Walnut",0,0,1975,577,2468,59,49);
    box("Roller","Walnut",0,0,2429,-620,2468,57,48);
    for(let i=-1;i<=1;i++) box("Counter","Oak",i===0?0:3,0,883,i*319,2280,46,317);
    for(let i=-3;i<=3;i++){
      const cloth=box("Canopy",i%2?"Cloth":"Linen",0,i*350,2100,0,350,800,1300);
      // Width runs left to right. Come up from the front hem, turn over
      // the eave and pull the middle below the line of the two rollers.
      sewn(cloth,4,5,(k,j,under)=>{
        const x=(k-1.5)*1000/3, hem=(k-1.5)**2*50;
        const [z,y]=[[497,-460+hem],[491,-143],[438,-97],[0,57],[-500,490]][j];
        return [x,y-(under?19:0),z-(under?10:0)];
      });
    }
    group();
    for(const s of sides){
      const x=s*464;
      box("Tray","Walnut",0,x,947,56,863,88,600);
      for(const t of sides) {
        box("Crate side","Oak",0,x+t*418,1010,56,32,112,602);
        box("Crate end","Oak",0,x,1010,56+t*279,824,110,39);
      }
      const red=s===1, count=red?4:3, w=red?180:222;
      for(let i=0;i<count;i++) for(const z of [-64,161]){
        const harvest=box("Harvest",red?"Enamel":"Cloth",0,x+(2*i+1-count)*(red?96:124),red?1068:1076,z,w,w,w);
        harvest.edits=[turned(6,[[-500,279],[42,500],[380,390],[475,4]])];
      }
    }
  });
}

function bucket() {
  return make(({box,round,group})=>{
    round("Bottom","Walnut",0,12,0,272,24);
    for(let i=0;i<14;i++) {
      const points:number[]=[],faces:number[]=[];
      for(const y of [-500,500]){
        const r=y>0?500:412;
        for(const [s,dr] of [[-1,-40],[-1,-7],[-.91,0],[.91,0],[1,-7],[1,-40]]){
          const a=(2*i+s)*Math.PI/14;
          points.push(Math.round((r+dr)*Math.sin(a)),y,Math.round((r+dr)*Math.cos(a)));
        }
      }
      for(let j=0;j<6;j++) {
        const k=(j+1)%6;
        faces.push(j,k,k+6,j+6);
      }
      faces.push(6,7,10,11,7,8,9,10,5,4,1,0,4,3,2,1);
      box("Stave","Oak",0,0,166,0,347,328,347).edits=[["Mesh",12,...points,...faces]];
    }
    group();
    for(const y of [45,289]){
      const d=y===45?302:350;
      box("Band","Iron",0,0,y,0,d,37,d).edits=[turned(14,[
        [-500,460],[-500,492],[500,500],[500,470]])];
    }
    for(const s of sides){
      const rivet=box("Rivet","Old brass",0,s*177,287,0,39,39,37);
      rivet.edits=[facing(12,[[-500,500],[300,500],[500,312],[500,7]])];
      rivet.yaw=s>0?90:270;
      box("Link","Iron",0,s*183,316,0,13,66,15);
    }
    const bail=box("Bail","Iron",0,0,343,0,379,417,14);
    bail.edits=[loop(40,6,19,"top")];
    const grip=box("Grip","Walnut",0,0,544,0,39,39,132);
    grip.yaw=90;
    grip.edits=[facing(12,[[-500,171],[-500,413],[-451,500],[451,500],[500,413],[500,171]])];
  });
}

function ladder() {
  return make(({box,group})=>{
    const lean=606, h=2660;
    for(const s of sides){
      group();
      const stile=box("Stile","Walnut",0,s*213,h/2,0,94,h,702);
      // Preserve flat feet and a full 96 mm deep section on a leaning rail.
      sewn(stile,2,2,(i,j,back)=>[(i-.5)*628+(j-.5)*-372*s,(j-.5)*1000,
        (back?-68:68)+(j-.5)*-864]);
      for(const y of [71,2576]){
        const x=Math.round((230-35*y/h)*s), z=Math.round(303-lean*y/h);
        box("Binding","Iron",3,x,y,z,64,49,112);
      }
    }
    group();
    for(let i=0;i<9;i++){
      const y=237+i*274, z=Math.round(303-lean*y/h);
      const step=box("Oak rung","Oak",0,0,y,z,51,47,Math.round(531-70*y/h));
      step.yaw=90;
      step.edits=[facing(8,[[-500,6],[-500,500],[500,500],[500,6]])];
    }
  });
}

function woodpile() {
  return make(stock=>{
    const {box,group}=stock;
    for(const s of sides){
      group();
      for(const t of sides) {
        const h=t===1?1190:1430;
        box("Post","Walnut",0,s*812,h/2,t*289,77,h,77);
      }
      box("Foot rail","Oak",0,s*624,53,0,105,106,713);
      beam(stock,"Rafter","Walnut",[812*s,1423,-358],[812*s,1119,380],80,77);
      beam(stock,"Brace","Oak",[812*s,618,289],[812*s,1105,-284],52,71);
    }
    group();
    box("Deck","Walnut",3,0,128,0,1632,52,666);
    beam(stock,"Lean to","Oak",[0,1521,-480],[0,1124,480],1907,46);
    for(const z of [-441,-224,-7,210,427])
      box("Batten","Walnut",0,0,Math.round(1354-z*.414),z,1934,26,31);
    for(let row=0;row<4;row++){
      group();
      for(let i=0;i<7-row%2;i++){
        const x=(i*2-6+row%2)*108, y=264+row*181;
        const z=(31*i+57*row)%68-34, len=541+(43*i+17*row)%83;
        const bark=box("Bark","Walnut",0,x,y,z,220,220,len);
        bark.edits=[facing(8,[[-500,500],[500,500]])];
        for(const s of sides) {
          const cut=box("Cut end","Oak",0,x,y,z,220,220,len);
          cut.edits=[facing(8,[[500,500],[500,4]])];
          if(s<0) cut.yaw=180;
        }
      }
    }
  });
}
export const market={signpost,streetlamp,stall,bucket,ladder,woodpile};
