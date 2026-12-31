// Ordinary Studio drawings in millimeters. Front is +Z, with the floor at zero.
// Stock groups stay separate so the same assemblies can be reused on the shelf.
import { facing, turned, loop, make, sides, tilt, tools, type Finish } from "./furniture-stock.js";
import { assetId, type Pose } from "./studio-assets.js";
import { type Model } from "./studio-model.js";
import { normalize, type Recipe } from "./voxel/recipe.js";

type Stock = ReturnType<typeof tools>;
type Profile = [number, number][];
const paint = "Painted steel", steel = "Steel", brass = "Old brass", rust = "Rust";
const barrel: Profile = [[-500,450],[-435,500],[435,500],[500,450]];
const lip: Profile = [[-500,500],[390,500],[500,453]];
const flat: Profile = [[-500,500],[500,500]];

// A capped turning, with a stepped or rolled shoulder. Cap fans share their
// rim vertices with the shell. Even facet counts keep every face a quad.
function shaft(s: Stock, name: string, finish: Finish, x: number, y: number, z: number,
               diameter: number, length: number, axis: "x"|"y"|"z" = "z", profile = barrel, n = 12) {
  const p = s.part(name,finish,"Box",x,y,z,diameter,diameter,length,axis==="x"?90:0);
  const op = axis==="y" ? turned(n,profile) : facing(n,profile);
  if(axis==="y")[p.height,p.depth]=[length,diameter];
  if (op[0] !== "Mesh") throw Error("Use a turned mesh.");
  const end=op[1]-n;
  for(let i=1;i<n-1;i+=2)op.push(0,i,i+1,i+2,end,end+i+2,end+i+1,end+i);
  p.edits=[op];
}

// A quarter bend from a horizontal run into a riser. Turning it a quarter
// turn around Y makes a return into the wall. The collars seat the open ends.
function bend(s: Stock, name:string, finish:Finish, x:number,y:number,z:number,r:number,d:number,
              side: number, rise: number, yaw=0, n=10) {
  const points:number[]=[], faces:number[]=[], size=2*r+d;
  for(let i=0;i<=6;i++)for(let j=0;j<n;j++){
    const a=i*Math.PI/12, b=j*2*Math.PI/n, radius=r+d/2*Math.cos(b);
    points.push(Math.round(side*1000*radius*Math.sin(a)/size),
      Math.round(-rise*1000*radius*Math.cos(a)/size),Math.round(500*Math.sin(b)));
    const k=i*n+j, l=i*n+(j+1)%n;
    if(i)faces.push(...(side*rise>0?[k-n,k,l,l-n]:[k-n,l-n,l,k]));
  }
  const p=s.part(name,finish,"Box",x,y,z,size,size,d,yaw);
  p.edits=[["Mesh",points.length/3,...points,...faces]];
  return p;
}

function dial(s:Stock,x:number,y:number,z:number,angle:number){
  shaft(s,"Rolled bezel",steel,x,y,z,124,32,"z",lip,32);
  // The enamel face lies on the metal, with no hidden second cylinder.
  const face=facing(32,[[500,500]]);
  if(face[0]!=="Mesh")throw Error("Use a turned face.");
  for(let i=1;i<31;i+=2)face.push(0,i+2,i+1,i);
  s.part("Dial","Porcelain","Box",x,y,z+9,103,103,16).edits=[face];
  for(const a of [-60,0,60]){
    const t=a*Math.PI/180;
    tilt(s.box("Scale tick",rust,0,x-Math.round(40*Math.sin(t)),y+Math.round(40*Math.cos(t)),z+18,4,11,2),a);
  }
  const t=angle*Math.PI/180;
  tilt(s.box("Needle",brass,0,x-Math.round(13*Math.sin(t)),y+Math.round(13*Math.cos(t)),z+23,5,48,3),angle);
  s.box("Spindle",steel,2,x,y,z+21,12,12,14);
}

function lever(s:Stock,x:number,y:number,z:number){
  s.box("Switch seat",brass,4,x,y,z,62,120,24);
  s.box("Switch slot","Enamel",2,x,y,z+13,32,92,6);
  shaft(s,"Pivot",steel,x,y,z+26,24,52,"x",flat,8);
  tilt(s.box("Throw arm",steel,0,x+10,y+20,z+34,12,62,14),-26);
  shaft(s,"Switch handle","Enamel",x+22,y+44,z+34,27,52,"x",barrel,16);
}

// Studio currently has one custom enamel per model. A grained, almost
// black layer stands in for the isolators, belts and insulating parts.
function insulators(s:Stock){
  s.glaze({color:0x252829,rough:93,bump:16,layers:[
    {noise:[0,180,41,45,3,0,25],ramp:[[0,0x141719],[100,0x373935]],blend:"Normal",opacity:75}
  ]});
}

function skid(s:Stock,w:number,d:number){
  insulators(s);
  for(const side of sides){
    s.group();
    const z=side*(d/2-70);
    for(const sign of sides){
      const x=sign*(w/2-120);
      s.round("Isolation foot","Enamel",x,20,z,126,40);
      s.round("Bearing washer",rust,x,43,z,132,8);
      shaft(s,"Anchor nut",steel,x,149,z,38,16,"y",flat,6);
    }
    s.box("Channel web",paint,3,0,94,z, w,84,68);
    for(const y of [52,136])s.box("Channel flange",y===52?rust:steel,2,0,y,z,w,12,110);
    s.box("Cross member",paint,4,side*(w/2-250),102,0,94,80,d-200);
  }
}

function generator(){
  return make(s=>{
    skid(s,2420,1060);
    s.group();
    // Separate radiator core, side tanks and a comb of recessed shutters.
    s.box("Core","Enamel",14,-1060,695,0,170,1106,814);
    for(const k of sides){
      s.box("Radiator header",paint,16,-1060,695,k*420,220,1106,80);
      s.box("Toe plate",rust,3,-1060,163,k*420,226,42,85);
    }
    for(let i=0;i<10;i++)s.box("Air shutter",steel,3,-1149,245+i*99,0,22,19,766);
    s.group();
    s.box("Sump",rust,14,-430,266,0,814,236,550);
    for(const k of sides)s.box("Engine bearer",paint,9,-431,248,k*316,922,212,110);
    s.box("Crankcase",paint,22,-430,596,0,978,548,740);
    for(let i=0;i<4;i++){
      const x=-780+i*232;
      s.box("Cylinder head",steel,14,x,906,0,208,132,682);
      s.box("Rocker cover",paint,19,x,1004,0,198,76,600);
      s.box("Inspection cover",steel,16,x,586,372,171,174,38);
      shaft(s,"Plug",brass,x,586,399,50,20,"z",flat,6);
      s.round("Fuel line",brass,x,815,374,18,282);
    }
    shaft(s,"Injection rail",brass,-430,843,380,43,896,"x",flat,10);
    shaft(s,"Coolant return",rust,-953,694,0,158,132,"x",flat);
    for(const x of [-760,-136])s.box("Tank support",steel,5,x,1084,0,90,88,586);
    s.box("Day tank",paint,40,-444,1260,0,982,280,630);
    for(const x of [-760,-136])s.box("Tank band",steel,10,x,1260,0,46,304,650);
    s.round("Filler neck",rust,-536,1421,160,94,46);
    s.round("Filler cap",brass,-536,1451,160,110,22);
    s.box("Cap grip",steel,4,-536,1469,160,82,16,18);
    s.group();
    // The silencer rises behind the switch panel beside the steam outlet.
    shaft(s,"Manifold",rust,202,804,-316,126,756,"x",flat);
    bend(s,"Hot bend",rust,580,924,-316,120,126,1,1);
    s.round("Exhaust throat",steel,700,1008,-316,130,174);
    s.round("Silencer",paint,700,1212,-316,232,302);
    for(const y of [1076,1348])s.round("Rolled seam",rust,700,y,-316,246,22);
    s.round("Exhaust",steel,700,1452,-316,108,204);
    s.round("Soot lip","Enamel",700,1555,-316,98,6);
    s.group();
    shaft(s,"Flywheel",rust,147,600,0,580,210,"x",flat,20);
    shaft(s,"Alternator",paint,672,600,0,650,862,"x",
      [[-500,425],[-440,500],[306,500],[385,472],[488,380],[500,340]],24);
    for(let i=0;i<10;i++){
      const t=(i+.5)*Math.PI/10;
      s.box("Cooling rib",steel,2,605,600+Math.round(319*Math.cos(t)),Math.round(319*Math.sin(t)),548,16,35);
    }
    for(const x of [350,832]){
      shaft(s,"Stator band",paint,x,600,0,680,36,"x",flat,20);
      s.box("Motor saddle",paint,10,x,235,0,154,186,868);
    }
    shaft(s,"Fan cover",steel,1105,600,0,416,44,"x",lip,20);
    for(let i=-2;i<=2;i++)s.box("Cooling slot","Enamel",3,1128,600+60*i,0,12,22,300-38*Math.abs(i));
    s.group();
    for(const x of [282,770])s.box("Panel stay",steel,4,x,950,264,60,406,46);
    s.box("Control box",paint,12,526,1200,296,640,452,242);
    s.box("Lid gasket","Enamel",5,526,1200,418,620,432,12);
    s.box("Instrument plate",steel,5,526,1200,430,614,426,14);
    for(const x of [333,510])dial(s,x,1272,449,x===333?32:-42);
    lever(s,721,1204,446);
    for(const x of [305,366,427,488])shaft(s,"Fuse cap","Enamel",x,1104,452,36,38,"z",flat,16);
    s.box("Maker plate",brass,2,-806,394,371,138,65,8);
  });
}

function pump(){
  return make(s=>{
    skid(s,1370,610);
    s.group();
    for(const x of [-474,-168,320])s.box("Pump saddle",paint,6,x,212,0,128,140,460);
    shaft(s,"Motor",paint,-334,410,0,354,553,"x",barrel,26);
    for(const k of sides)for(let i=-2;i<=2;i++)
      s.box("Motor fin",steel,2,-334,410+i*52,k*Math.round(Math.sqrt(178**2-(i*52)**2)),425,12,34);
    shaft(s,"Tail shroud",rust,-592,410,0,370,81,"x",barrel,26);
    s.box("Terminal cover",paint,9,-314,614,0,206,96,186);
    s.box("Box seam",steel,3,-314,642,0,211,12,193);
    shaft(s,"Drive shaft",steel,45,410,0,74,238,"x");
    for(const x of [-27,90])shaft(s,"Coupling",steel,x,410,0,170,64,"x",barrel,22);
    s.group();
    shaft(s,"Volute",paint,320,410,0,461,348,"x",
      [[-500,348],[-420,390],[-240,484],[30,500],[400,448],[500,323]],32);
    shaft(s,"Split seam",rust,337,410,0,475,30,"x",flat,32);
    shaft(s,"Intake neck",steel,548,410,0,149,167,"x",barrel,24);
    shaft(s,"Intake flange",paint,615,410,0,262,33,"x",barrel,32);
    shaft(s,"Intake bore","Enamel",633,410,0,118,7,"x",flat,24);
    s.round("Discharge neck",steel,320,683,64,146,214);
    shaft(s,"Discharge flange",rust,320,781,64,256,35,"y",barrel,32);
    shaft(s,"Cap",paint,320,805,64,247,14,"y",lip,32);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,u=Math.round(101*Math.sin(a)),v=Math.round(101*Math.cos(a));
      shaft(s,"Hex bolt",brass,636,410+u,v,24,20,"x",flat,6);
      shaft(s,"Stud",steel,320+u,815,64+v,21,22,"y",flat,6);
    }
    s.box("Inspection plaque",brass,3,-309,604,96,128,42,9);
  });
}

// Roll an editable fitting through 90 degrees, retaining its shared points.
function roll(p:Model["parts"][number]){
  const op=p.edits![0];
  if(op[0]!=="Mesh")throw Error("Use mesh stock.");
  for(let j=3;j<2+3*op[1];j+=3)[op[j],op[j+1]]=[-Number(op[j+1]),op[j]];
  [p.height,p.depth]=[p.depth,p.height];
}

function pipeRun(){
  return make(s=>{
    shaft(s,"Feed pipe",paint,0,148,0,108,2016,"x",flat,24);
    for(const sign of sides){
      s.group();
      // Sweep into a wall plate at the back, with a bolted union ahead of it.
      const elbow=bend(s,"Return bend",paint,sign*1008,-132,0,132,108,sign,-1,0,16);
      roll(elbow); elbow.y=148;elbow.z=-132;
      shaft(s,"Wall flange",rust,sign*1140,148,-141,188,26,"z",barrel,20);
      const x=sign*752;
      for(const k of sides)shaft(s,"Pipe union",steel,x+k*14,148,0,176,22,"x",barrel,18);
      shaft(s,"Packing ring",rust,x,148,0,168,7,"x",flat,20);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        shaft(s,"Tie bolt",brass,x,148+Math.round(71*Math.sin(a)),Math.round(71*Math.cos(a)),19,74,"x",flat,6);
      }
      s.box("Bracket plate",paint,3,sign*439,148,-146,68,262,16);
      s.box("Shelf angle",steel,2,sign*439,84,-36,54,16,208);
      shaft(s,"Retaining band",rust,sign*439,148,0,124,40,"x",flat,20);
      for(const y of [44,252])shaft(s,"Anchor",brass,sign*439,y,-131,20,18,"z",flat,6);
    }
    s.group();
    shaft(s,"Valve chest",brass,0,148,0,182,255,"x",
      [[-500,310],[-338,310],[-170,480],[0,500],[170,480],[338,310],[500,310]],20);
    shaft(s,"Bonnet",steel,0,148,92,96,98);
    shaft(s,"Stem",brass,0,148,162,36,60);
    s.part("Valve wheel",rust,"Box",0,148,198,296,296,24).edits=[loop(26,6,42)];
    for(const a of [0,60,120])tilt(s.box("Wheel spoke",paint,0,0,148,198,277,14,14),a);
    shaft(s,"Hub",steel,0,148,204,52,42,"z",barrel,16);
  });
}

function lamp(){
  return make(s=>{
    s.box("Ceiling plate",steel,3,0,169,0,1110,22,156);
    s.box("Rolled reflector",paint,8,0,142,0,1068,38,192);
    shaft(s,"Tube","Porcelain",0,100,0,72,980,"x",flat,16);
    for(const side of sides){
      s.group();
      s.box("End shield",paint,11,side*510,107,0,68,82,169);
      shaft(s,"Socket",brass,side*470,100,0,84,25,"x");
      s.box("Folded lip",steel,2,0,121,side*91,1064,16,10);
    }
    s.group();
    for(let i=-3;i<=3;i++){
      const hoop=s.part("Guard hoop",steel,"Box",i*158,100,0,200,200,8,90);
      const op=loop(12,4,20,"top");
      if(op[0]==="Mesh")for(let k=3;k<2+3*op[1];k+=3){
        op[k]=-Number(op[k]);op[k+1]=-Number(op[k+1]);
      }
      hoop.edits=[op];
      // Fold the clip over the wire. The square upper end seats in the
      // reflector, the two lower corners are clipped back by three mm.
      for(const side of sides){
        const clip=s.part("Crimp",paint,"Box",i*158,116,side*96,12,40,10);
        const section=[-500,-425,-250,-500,250,-500,500,-425,500,500,-500,500];
        const layer=(z:number)=>section.flatMap((v,j)=>j%2?[v,z]:[v]);
        clip.edits=[["Mesh",12,...layer(-500),...layer(500),
          0,3,2,1, 0,5,4,3, 6,7,8,9, 6,9,10,11,
          0,1,7,6, 1,2,8,7, 2,3,9,8, 3,4,10,9, 4,5,11,10, 5,0,6,11]];
      }
    }
    for(const sign of sides)shaft(s,"Guard wire",steel,0,15,sign*49,9,961,"x",flat,6);
  });
}

function pull(s: Stock,x:number,y:number,z:number){
  for(const k of sides)s.box("Handle lug",steel,3,x+k*63,y,z+17,19,21,40);
  shaft(s,"Worn pull",brass,x,y,z+36,21,148,"x");
}
function bench(){
  return make(s=>{
    s.box("Recessed toe",rust,4,0,54,-28,1620,108,592);
    s.box("Sink case",paint,9,0,368,-20,1740,528,672);
    for(const k of sides)s.box("End cheek",paint,3,k*861,742,-20,18,254,672);
    s.box("Back",paint,3,0,742,-348,1690,254,20);
    for(const sign of sides){
      s.group();
      const x=sign*553;
      s.box("Cupboard front",paint,5,x,487,326,584,745,28);
      pull(s,x-sign*178,744,340);
      for(const y of [204,760])s.round("Lift hinge",steel,sign*849,y,337,25,86);
    }
    s.group();
    for(const y of [236,487,738]){
      s.box("Drawer",steel,4,0,y,326,504,242,28);
      pull(s,0,y+38,340);
    }
    s.group();
    // Four slabs surround a real opening, with the bowl below the worktop.
    s.box("Draining board",steel,5,298,885,0,1204,50,750);
    s.box("Sink edge",steel,4,-838,885,0,124,50,750);
    for(const k of sides)s.box("Sink surround",steel,3,-540,885,k*273,472,50,204);
    for(const k of sides){
      s.box("Basin end","Enamel",2,-540+k*243,782,0,16,242,358);
      s.box("Basin side","Enamel",2,-540,782,k*178,470,242,16);
    }
    s.box("Basin floor","Enamel",5,-540,661,0,496,28,366);
    s.round("Waste",steel,-540,676,-73,80,6);
    for(let i=-2;i<=2;i++)s.box("Drain slot",brass,0,-540+i*11,680,-73,4,2,44-6*Math.abs(i));
    for(let i=0;i<7;i++)s.box("Drain rib",steel,2,-238+i*52,911,10,14,8,438);
    s.box("Splash guard",paint,4,0,993,-360,1794,172,30);
    s.group();
    s.round("Tap foot",brass,-540,921,-237,68,24);
    s.round("Riser",steel,-540,1022,-237,32,184);
    for(const k of sides)bend(s,"Spout",steel,-540,1114,-154,83,32,k,-1,270);
    s.round("Aerator",brass,-540,1108,-71,41,26);
    shaft(s,"Tap barrel",brass,-540,958,-232,47,187,"x");
    for(const k of sides){
      s.round("Tap gland",steel,-540+k*77,990,-232,26,58);
      shaft(s,"Tap cross",brass,-540+k*77,1020,-232,16,76);
    }
  });
}

function tank(){
  return make(s=>{
    s.round("Floor ring",rust,0,32,0,824,64);
    s.round("Plinth",paint,0,151,0,776,176);
    s.round("Lower collar",steel,0,250,0,814,66);
    s.group();
    s.round("Sight vessel","Glass",0,1010,0,691,1460);
    // A graduated sample carrier is visible through the jacket.
    s.round("Carrier spindle",steel,0,1010,-52,44,1460);
    for(let i=0;i<3;i++){
      const y=442+i*405;
      s.round("Sample tray",brass,0,y,-52,478,24);
      for(const sign of sides){
        s.round("Sample pot","Enamel",sign*118,y+116,8,151,208);
        s.round("Sample lid",steel,sign*118,y+228,8,161,18);
        s.round("Lid button",brass,sign*118,y+249,8,62,27);
      }
    }
    for(const x of [-265,265])for(const z of [-265,265]){
      s.round("Tie rod",steel,x,1010,z,23,1500);
      for(const y of [300,1720,1856])shaft(s,"Lock nut",steel,x,y,z,45,34,"y",flat,6);
    }
    s.group();
    s.round("Upper collar",steel,0,1790,0,812,104);
    s.round("Cover",paint,0,1861,0,723,54);
    s.round("Inspection port",brass,0,1920,0,240,72);
    s.round("Stopper",steel,0,1964,0,252,24);
    s.round("Feed",steel,-214,1974,0,64,188);
    bend(s,"Neck",steel,-128,2068,0,86,64,-1,-1);
    shaft(s,"Inlet",brass,-82,2154,0,68,110,"x");
    s.box("Level scale",paint,4,0,1010,343,68,1472,22);
    for(let i=0;i<21;i++)s.box("Graduation",steel,0,-12,392+i*62,356,i%5?18:42,5,6);
  });
}

function cabinet(){
  return make(s=>{
    insulators(s);
    s.box("Plinth",rust,6,0,55,-12,728,110,386);
    s.box("Folded shell",paint,14,0,954,-23,776,1692,423);
    s.box("Rain hood",steel,6,0,1810,0,810,24,512);
    s.group();
    s.box("Sealed joint","Enamel",5,0,956,189,722,1630,12);
    s.box("Door leaf",paint,11,0,956,209,709,1614,38);
    for(const y of [346,956,1566]){
      s.round("Hinge pin",steel,-360,y,212,38,142);
      for(const k of sides)s.round("Knuckle",rust,-360,y+k*44,212,52,42);
    }
    s.box("Latch plate",steel,4,284,968,231,74,242,12);
    shaft(s,"Door lock",brass,284,1035,248,44,34);
    s.box("Latch",brass,6,284,971,261,26,158,20);
    for(let j=0;j<6;j++){
      s.box("Air slot","Enamel",0,0,290+j*47,229,460,26,4);
      s.box("Louver",steel,3,0,303+j*47,236,470,12,28);
    }
    s.group();
    s.box("Switch frame",steel,5,0,1380,231,534,404,14);
    for(const x of [-154,0,154]){
      dial(s,x,1468,249,x===0?-55:12);
      lever(s,x,1295,242);
    }
    s.box("Tag holder",brass,2,-45,823,236,166,64,16);
    s.box("Circuit card","Porcelain",0,-45,823,245,148,46,2);
  });
}

function shelf(){
  return make(s=>{
    for(const sign of sides){
      s.group();
      for(const k of sides){
        const x=sign*568,z=k*220;
        s.box("Post foot",rust,3,x,10,z,87,20,80);
        s.box("Angle side",paint,1,x,996,z,11,1960,62);
        s.box("Angle flange",steel,1,x-sign*23,996,z+25*k,49,1960,10);
      }
      tilt(s.box("Brace",paint,0,0,1020,-244,34,2026,9),sign*33);
    }
    for(const y of [172,720,1268,1816]){
      s.group();
      s.box("Shelf pan",steel,4,0,y,0,1132,30,412);
      for(const k of sides){
        s.box("Channel lip",paint,2,0,y-12,k*204,1100,56,14);
        shaft(s,"Carriage bolt",brass,k*537,y,250,26,20,"z",flat,8);
      }
    }
    for(const [x,y,w,h] of [[-35,187,856,360],[-268,735,452,312],[243,735,440,230],[177,1283,656,322]]){
      s.group();
      s.box("Packing case","Oak",5,x,y+h/2,0,w,h,354);
      for(const k of sides){
        s.box("Corner batten","Walnut",3,x+k*(w/2-47),y+h/2,179,54,h,28);
        s.box("Steel strap",rust,1,x+k*(w/2-114),y+h/2,0,22,h+2,362);
      }
      s.box("Case lid","Walnut",4,x,y+h+9,0,w+8,20,363);
      s.box("Shipping plate",brass,1,x,y+h/2,179,142,72,7);
    }
  });
}

function consoleDesk(){
  return make(s=>{
    insulators(s);
    for(const side of sides){
      s.group();
      const x=side*544;
      s.box("Foot rail",rust,5,x,32,-20,348,64,502);
      s.box("Pedestal",paint,9,x,421,-30,346,718,502);
      for(const y of [240,469,672]){
        s.box("File drawer",steel,6,x,y,238,313,y===672?157:212,38);
        pull(s,x,y+22,257);
      }
    }
    s.box("Back rail",paint,4,0,545,-264,760,238,32);
    s.box("Desk top","Walnut",9,0,796,0,1492,52,669);
    s.box("Worn edge",steel,4,0,796,336,1488,50,18);
    for(const k of sides){
      s.group();
      const x=k*346;
      s.box("Monitor foot",steel,5,x,840,-119,342,40,210);
      s.box("Monitor column",paint,6,x,928,-131,140,144,106);
      s.box("Monitor shell",paint,22,x,1105,-137,612,386,308);
      s.box("Screen rim",steel,8,x,1118,19,558,319,29);
      s.box("Black glass backing","Enamel",4,x,1118,34,522,282,14);
      if(k<0)for(const [j,w] of [226,142,304,288,84].entries())
        s.box("Signal","Amber",0,x-212+w/2,1190-j*31,42,w,6,2);
      s.box("Screen glass","Glass",4,x,1118,47,515,276,14);
      for(let j=0;j<7;j++)s.box("Cooling vent","Enamel",1,x-150+j*50,1298,-118,20,7,142);
      shaft(s,"Brightness knob","Enamel",x+196,940,25,31,30,"z",lip,20);
    }
    s.group();
    s.box("Key tray",steel,7,-91,840,197,652,36,194);
    for(let j=0;j<3;j++)for(let i=0;i<12;i++)
      s.box("Key",i===11?rust:"Enamel",3,-367+i*50+j*5,867,142+j*49,45,20,44);
    s.box("Trackball seat",paint,9,419,853,200,212,64,169);
    s.part("Trackball",brass,"Sphere",419,877,200,112,112,112);
  });
}

// Same fields used by store-pictures.libraryShelf. The thumbnail, file and
// placed version all come from the same builder and content hash.
const stock = {
  generator:["Generator set","Props","generator engine alternator plant",generator],
  pump:["Flanged pump","Props","pump water motor plant",pump],
  pipe:["Pipe and gate valve","Props","pipe return plumbing wheel",pipeRun],
  lamp:["Caged tube light","Lighting","ceiling lamp wire guard",lamp],
  bench:["Laboratory sink","Furniture","lab bench sink cupboards",bench],
  tank:["Specimen tank","Props","lab specimen tank glass",tank],
  cabinet:["Switch cabinet","Props","electrical cabinet gauges switch",cabinet],
  shelf:["Steel storage rack","Furniture","shelf store boxes rack",shelf],
  desk:["Control station","Furniture","control desk monitors keyboard",consoleDesk],
} as const;
type Kind = keyof typeof stock;
export function equipmentShelf(){
  return (Object.keys(stock) as Kind[]).map(kind=>{
    const [title,category,words,load]=stock[kind];
    const model=load();
    return {kind,id:"works-"+kind,title,category,tags:(title+" "+category+" "+words+" "+
      [...new Set(model.parts.map(p=>p.finish))].join(" ")).toLowerCase(),hash:assetId(model),load:()=>model};
  });
}

export function guardThings(recipe:Recipe): Recipe {
  const next=structuredClone(recipe), s=next.studio!;
  const poses=new Map<Kind,Pose[]>();
  function put(key:Kind,x:number,y:number,z:number,yaw=0,liftMm=0){
    const list=poses.get(key)??[];
    list.push({x,y,z,yaw,scale:100,...(liftMm?{liftMm}:{solid:1})});
    poses.set(key,list);
  }
  // Keep every guard-room pose and the original light sources. Only replace
  // flush ceiling fixtures away from the guard, stairs and entrance.
  const cleared = new Set<string>();
  for(const a of s.models!)a.poses=a.poses.filter(p=>{
    const name=a.model.parts[0].name;
    const key=p.x+","+p.z;
    if(name==="Bed" && (key==="-7200,-1300" || key==="7000,-26850") ||
       name==="Desk" && (key==="5600,-1850" || key==="12850,-7000")){
      cleared.add(key);
      put(name==="Desk"?"desk":p.y<0?"pump":"generator",p.x,p.y,p.z,p.yaw);
      return false;
    }
    if(name==="Housing" && p.liftMm && p.z<=1000 && p.z>=-16000 && p.x!==15000){
      put("lamp",p.x,p.y,p.z,p.yaw,p.liftMm+92-180);
      return false;
    }
    return true;
  });
  s.models=s.models!.filter(a=>a.poses.length);
  s.zones=s.zones!.filter(z=>z.kind!=="boundary" || !cleared.has(z.x+","+z.z));

  // Back plates sit on the actual wall planes. The west corridor's high
  // pipe and low cable stay in place on either side of the leaking branch.
  put("pipe",-1046,0,-11000,90,2152);
  for(const x of [-7200,-4100])put("pipe",x,0,2546,180,1860);
  for(const x of [3200,10800])put("pipe",x,-3000,-23546,0,2010);
  put("pipe",7000,-3000,-27546,0,1900);
  for(const x of [5000,7400])put("bench",x,0,-11600);
  for(const x of [4600,7200,11400])put("bench",x,0,-5250,180);
  for(const x of [9900,11100,12300])put("tank",x,0,-11300);
  put("tank",12700,0,-9600);
  put("cabinet",6860,0,1230,270);
  put("cabinet",-2120,0,-3100,270);
  put("shelf",-6900,0,-9260,90);

  for(const item of equipmentShelf()){
    const copies=poses.get(item.kind);
    if(copies?.length)s.models.push({hash:item.hash,model:item.load(),poses:copies});
  }
  s.decals!.push(
    {kind:"Splatter",x:-7330,y:150,z:-810,size:835,angle:26,normal:[0,1000,0],opacity:78,tint:0x171811},
    {kind:"Damp",x:-1200,y:1990,z:-10248,size:512,angle:0,normal:[1000,0,0],opacity:64,tint:0x713e21},
    {kind:"Damp",x:10048,y:-1130,z:-23700,size:467,angle:0,normal:[0,0,1000],opacity:59,tint:0x874626},
    {kind:"Ash",x:7200,y:1860,z:1280,size:971,angle:197,normal:[-1000,0,0],opacity:77}
  );
  return normalize(next);
}
