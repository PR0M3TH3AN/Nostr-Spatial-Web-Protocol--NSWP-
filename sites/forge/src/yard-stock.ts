// Reusable Studio assemblies. Local ground is y=0 and front is +Z.
import { beam, make, turned, type Finish, type tools } from "./furniture-stock.js";

type Stock = ReturnType<typeof tools>;
function spin(s:Stock,name:string,finish:Finish,x:number,y:number,z:number,d:number,h:number,
              profile:[number,number][],n=16) {
  const op=turned(n,profile);
  if(op[0]!=="Mesh")throw Error("Expected a turned part.");
  const end=op[1]-n;
  // Pair adjacent fan triangles into quads. The bottom faces down.
  for(let i=1;i<n-1;i+=2)op.push(0,i,i+1,i+2,end,end+i+2,end+i+1,end+i);
  s.part(name,finish,"Box",x,y,z,d,h,d).edits=[op];
}
const rolled:[number,number][]=[[-500,460],[-400,500],[400,500],[500,460]];

export function loadingPallets(){
  return make(s=>{
    for(const layer of [0,1]){
      const y=layer*146,x=layer*49,z=layer*53;
      s.group();
      for(const dx of [-470,0,470]){
        s.box("Runner","Walnut",4,x+dx,y+12,z,140,24,800);
        for(const dz of [-320,0,320])s.box("Foot","Oak",5,x+dx,y+63,z+dz,136,78,144);
      }
      for(const dz of [-320,0,320])s.box("Crosspiece","Oak",3,x,y+112,z+dz,1100,20,147);
      for(let k=-3;k<=3;k++){
        if(layer&&k===1)continue;
        const dx=x+k*159+(layer&&k===2?9:0);
        s.box("Deck board",k===-1?"Walnut":"Oak",3,dx,y+134,z,143,24,800).yaw=layer&&k===2?2:0;
        if(layer)for(const dz of [-320,320])s.round("Nail","Rust",dx-38,y+146,z+dz,10,2);
      }
    }
  });
}

export function cableReel(){
  return make(s=>{
    for(const y of [32,652]){
      s.group();
      spin(s,"Timber flange","Oak",0,y,0,870,64,rolled,24);
      spin(s,"Edge band","Rust",0,y,0,874,24,rolled,24);
    }
    s.group();
    spin(s,"Winding core","Walnut",0,342,0,480,556,rolled);
    for(let k=0;k<14;k++){
      const d=684-Math.max(0,k-10)*12;
      const p=s.box("Cable turn",k===12?"Rust":"Steel",0,0,84+k*40,0,d,42,d);
      p.edits=[turned(18,[[-500,477],[-212,500],[212,500],[500,477]])];
    }
    s.group();
    spin(s,"Hub","Steel",0,692,0,210,16,rolled);
    spin(s,"Axle socket","Rust",0,703,0,101,14,rolled);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      spin(s,"Tie rod","Old brass",Math.round(185*Math.cos(a)),691,Math.round(185*Math.sin(a)),32,14,rolled,6);
    }
  });
}

// A caged service light. Embers is the Studio's luminous finish.
export function yardLight(){
  return make(s=>{
    s.box("Footing","Painted steel",19,0,96,0,478,192,478);
    s.box("Base plate","Rust",4,0,202,0,270,20,270);
    for(const x of [-97,97])for(const z of [-97,97])spin(s,"Anchor nut","Steel",x,226,z,33,28,rolled,6);
    s.group();
    spin(s,"Cast pedestal","Painted steel",0,475,0,190,526,[[-500,500],[-430,500],[-370,366],[429,336],[460,390],[500,390]]);
    spin(s,"Mast","Painted steel",0,1608,0,95,1740,rolled);
    for(const y of [820,2000,2375])spin(s,"Clamp","Rust",0,y,0,114,42,rolled);
    s.box("Outreach","Steel",5,0,2380,290,52,60,640);
    beam(s,"Brace","Rust",[0,1998,30],[0,2356,413],36);
    s.group();
    spin(s,"Shade","Painted steel",0,2290,516,362,120,[[-500,500],[-422,500],[302,232],[500,213]]);
    spin(s,"Lens","Embers",0,2167,516,142,134,rolled);
    spin(s,"Guard foot","Rust",0,2094,516,192,16,rolled);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      s.round("Guard","Steel",Math.round(88*Math.cos(a)),2166,516+Math.round(88*Math.sin(a)),8,132);
    }
  });
}

// A fan of curled, individual leaves, grit and three forked sticks. The
// depressed center vein lies on the floor. The margins turn up in the air.
export function windrow(){
  return make(s=>{
    for(let i=0;i<23;i++){
      if(i%6===0)s.group();
      const x=Math.round(Math.sin(i*7.14)*Math.cos(1.8*i)*492),z=Math.round(Math.cos(i*11.4)*196);
      const size=56+i*37%61;
      const p=s.box("Curled leaf",i%3?"Walnut":"Oak",0,x,6,z,Math.round(.57*size),12,size);
      p.yaw=i*137%360;
      p.edits=[["Mesh",12,
        -35,13,-478,0,-210,-500,40,126,-458,
        -480,348,-154,0,-500,-138,420,-155,-196,
        -348,-172,164,0,-362,211,481,467,175,
        -31,72,478,0,38,500,55,159,470,
        0,3,4,1,1,4,5,2,3,6,7,4,4,7,8,5,6,9,10,7,7,10,11,8]];
    }
    s.group();
    for(const [x,z,angle] of [[-279,-87,56],[143,125,114],[254,-142,72]]){
      s.box("Stick","Walnut",1,x,4,z,9,8,273).yaw=angle;
      s.box("Fork","Oak",1,x+42,3,z+24,6,6,108).yaw=angle-38;
    }
    for(let i=0;i<18;i++){
      const h=6+2*(i*23%9);
      s.box("Grit",i%4?"Concrete":"Rust",Math.floor(h/3),Math.round(518*Math.sin(i*4)),h/2,Math.round(231*Math.cos(i*1.2)),h+9,h,h+7).yaw=i*47%360;
    }
  });
}
