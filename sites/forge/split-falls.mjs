import { woodland } from "./woodland.mjs";

// A normal editable recipe, built entirely from the same strokes as the editor.
export function splitFalls() {
  const world=woodland(), s=world.studio;
  s.paint={...s.paint,grass:[124,232,109],rock:[211,207,208],soil:[170,135,103],cliff:35,water:"Glacier"};
  s.atmosphere={minutes:936,clouds:53,scale:61,speed:26,haze:24,shadows:false};
  s.fill=78;
  s.marks=[
    {kind:"forest",scale:92,radius:5350,points:[[-10800,2500,0],[-9000,-15500,0]]},
    {kind:"forest",scale:94,radius:5300,points:[[11100,2400,0],[9350,-16300,0]]},
  ];
  s.marks.push(
    {kind:"forest",scale:90,radius:4900,points:[[-8800,-15400,0],[6200,-17000,0]]},
    {kind:"pond",natural:true,depth:1050,radius:3640,points:[[-900,-3960,3890],[1040,-4070,3890]]},
    {kind:"river",natural:true,depth:520,radius:2100,falls:{rocks:100,seed:17,style:"braid",edits:[
      {id:25,x:-2960,z:-7810,scale:140},{id:28,x:-525,z:-9890,scale:167},
      {id:29,x:1470,z:-9340,scale:164},{id:30,scale:79},{id:31,scale:87},
      {id:32,x:210,z:-7890,scale:155},{id:33,x:-1120,z:-6900,scale:220},
      {id:35,scale:86},{id:36,x:2630,z:-6950,scale:83},
      {id:37,x:510,z:-6940,scale:90},{id:38,x:-2220,z:-5920,scale:187},
      {id:39,x:1970,z:-6230,scale:135},{id:43,x:-1180,z:-5390,scale:133} ]},
      points:[[-1780,-16800,10150],[-1400,-13600,9780],[-720,-11300,8190],[-450,-10100,8150],
        [-120,-8630,6160],[200,-7990,6090],[330,-6510,3880],[760,-4500,3800]]});
  function ribbon(style,rate,radius,seed,points,rocks=0){
    s.marks.push({kind:"river",radius,points,falls:{layer:true,style,rate,rocks,seed}});
  }
  ribbon("silk",122,450,21,[[-1830,-11300,8490],[-1750,-9950,8370],[-1260,-8360,6380],[-1050,-7720,6220],[-800,-6020,3900],[-720,-5300,3900]]);
  ribbon("torrent",115,680,3,[[0,-13600,10010],[490,-11200,8540],[520,-9890,8220],[1030,-8350,6400],[1210,-7630,6300],[1450,-6360,3940],[1770,-5410,3900]]);
  ribbon("braid",82,590,7,[[-970,-11100,8540],[-1060,-9770,8420],[-20,-8030,6310],[40,-7580,6190],[-210,-6110,3900],[-670,-5270,3900]]);
  ribbon("silk",130,310,32,[[630,-9860,8310],[1100,-8500,6910],[1360,-7720,6210],[1170,-6940,5260],[1030,-5880,3900]]);
  world.edits[0]={id:1,op:"add",radiusMm:4900,pointsMm:[[-6400,4130,-12200],[5800,4050,-12200]]};
  world.edits.push({id:9,op:"add",radiusMm:4650,pointsMm:[[-5300,5850,-15800],[3800,6350,-16300]]});
  return world;
}
