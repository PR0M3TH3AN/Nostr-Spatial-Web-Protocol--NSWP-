// Field party 07. Axle stations and dies in millimetres. +Z is the nose.
import {Press,tau,mix,plain,medium,close,type V,type Grid} from "./vehicle-skin.js";
export function survey(detail=false){
  const p=new Press(),rod=p.rod.bind(p),stamp=p.stamp.bind(p),turn=p.turn.bind(p),skin=p.skin.bind(p);
  const X:V=[1,0,0],Z:V=[0,0,1],pi=Math.PI;
  const ring:Grid=[28,14,8],trim:Grid=[12,7,0],stud:Grid=[6,0,0],rail:Grid=[6,4,3];
  // Washer, slotted head and recessed cut. All three follow the door transform.
  function screw(c:V,face:V){
    turn("iron",c,face,[[13,-3],[13,1],[7,2],[1,2]],[12,0,0],[4,0,0]);
    turn("chrome",c,face,[[8,1],[8,5],[5,7],[.1,7]],[10,0,0],[4,0,0]);
    const [x,y,z]=c,[a,,b]=face;
    rod("void",[x+7*a-5*b,y-2,z+7*b+5*a],[x+7*a+5*b,y+2,z+7*b-5*a],1.3,stud);
  }
  const wheel=(s:number,z:number)=>{
    const flat=s===1&&z<0,cy=flat?292:346;
    p.map=([x,y,l])=>[s*(x+(cy-y)*.045),Math.max(6,y),l];
    const lathe=(k:string,profile:number[][],steps:Grid,sections:Grid)=>
      turn(k,[720,cy,z],X,profile,steps,sections);
    lathe("rubber",[[192,-72],[300,-104],[344,-80],[355,-62],[355,62],[344,89],[307,102],[238,101],[194,72],[192,-72]],ring,[13,7,4]);
    lathe("rim",[[202,72],[210,95],[190,99],[174,71],[164,23],[120,24],[92,72],[4,76]],[24,12,7],[9,4,1]);
    lathe("iron",[[78,69],[72,107],[54,123],[1,127]],trim,[4,2,0]);
    for(let i=0;i<6;i++){
      const t=i*pi/3;
      turn("iron",[792,cy+98*Math.cos(t),z+98*Math.sin(t)],X,[[13,-26],[13,6],[1,6]],stud,[2,0,0]);
      turn("void",[757,cy+146*Math.cos(t+.52),z+146*Math.sin(t+.52)],X,[[29,-8],[1,1]],[7,0,0],close);
    }
    for(let i=0;i<26;i++){
      const a=i*tau/26;
      skin("rubber",close,close,(u,v)=>{
        const t=a+u*.16+Math.abs(v-.5)*.1;
        return [mix(646,794,v),cy+358*Math.cos(t),z+358*Math.sin(t)];
      });
    }
    p.map=q=>q;
    rod("iron",[-721,cy,z],[721,cy,z],78,rail);
    for(let j=0;j<3;j++)skin("iron",[8,3,0],medium,(u,v)=>
      [s*(596+v*84),cy-63+j*14+360*(u-.48)**2,z+(u-.5)*(1100-125*j)]);
  };
  // Rockers stop at each arch. The flange turns in towards the tyre.
  for(const s of [-1,1]){
    for(const z of [-1330,1330]){
      wheel(s,z);
      const arc=(u:number,r:number):V=>[s*916,394+r*Math.sin(pi*u),z+r*Math.cos(pi*u)];
      skin("body",[18,10,5],plain,(u,v)=>{
        const [x,y,l]=arc(u,439);
        return [x,mix(y,1050,v),l];
      });
      skin("lip",[22,10,5],[5,2,1],(u,v)=>{
        const [,y,l]=arc(u,441-44*v);
        return [s*(914+24*Math.sin(pi*v)-62*v**7),y,l];
      });
      skin("void",[16,8,4],plain,(u,v)=>{
        const [,y,l]=arc(u,407);
        return [s*(863-v*470),y,l];
      });
      stamp("void",[s*535,541,z],[0,0,-s*805],[0,580,0],186,0,[4,2,1]);
      stamp("rubber",[s*768,382,z-431],[s*261,0,0],[0,367,72],36,0,[3,1,0]);
    }
    for(const [a,b] of [[-2080,-1769],[-891,891],[1769,2080]]){
      skin("sill",[10,4,1],[6,2,1],(u,v)=>[s*(916-19*(1-v)**12-35*Math.exp(-((u-.3)**2*73+(v-.38)**2*19))),394+656*v,mix(a,b,u)]);
      rod("lip",[s*894,403,a],[s*894,403,b],24,rail);
    }
    // Cargo pressing with a shallow recess, a belt moulding and vertical folds.
    skin("cargo",[30,12,3],[16,6,2],(u,v)=>{
      const z=mix(-2080,806,u),y=mix(1048,2040,v);
      const d=Math.min(z+1960,681-z,y-1324,1935-y);
      return [s*(903-47*v**3-19*Math.tanh(d/11)-24*Math.exp(-((z+620)**2+(y-1500)**2)/29000)),y,z];
    });
    for(const z of [-2010,-940,744])rod("lip",[s*935,1060,z],[s*884,2020,z],10,[5,3,0]);
    for(const y of [929,1052,1224])rod("lip",[s*920,y,-2080],[s*920,y,813],y===1224?22:12,rail);
    stamp("body",[s*836,1640,2076],[0,0,-140*s],[0,801,0],19,76,[3,2,1]);
    stamp("rubber",[s*837,1630,802],[0,0,-105*s],[0,836,0],15,66,[3,1,1]);
    stamp("iron",[s*571,370,0],[0,0,-1956*s],[0,203,0],47,103,[4,2,1]);
    stamp("rim",[s*931,765,-642],[0,0,-211*s],[0,188,0],28,44,[4,1,0]);
    if(detail){
      for(const h of [695,833])for(const a of [-724,-560])screw([s*933,h,a],[s,0,0]);
      rod("rubber",[s*928,664,-739],[s*928,664,-548],5,trim);
    }
    turn("iron",[s*954,763,-642],[s,0,0],[[73,-14],[72,8],[1,14]],trim,[3,2,0]);
    // Hinge at the front. One trailing edge has dropped and pulled away.
    p.map=([x,y,z])=>[s*(x+(s===1?(2030-z)*.105:0)),y-(s===1?(2030-z)*.035:0),z];
    stamp("void",[911,1051,1405],[0,0,-1170],[0,433,0],15,0,[2,1,1]);
    stamp("body",[936,1061,1420],[0,0,-1188],[0,443,0],33,36,[6,3,1],12);
    for(const z of [857,1990])stamp("lip",[901,1647,z],[0,0,-81],[0,840,0],15,65,[2,1,1]);
    for(const y of [1280,1993])stamp("lip",[899,y,1425],[0,0,-1155],[0,119,0],15,55,[2,1,1]);
    for(const z of [908,1610,1939])rod("rubber",[915,1308,z],[915,1960,z],18,rail);
    for(const y of [1320,1946])rod("rubber",[912,y,884],[912,y,1952],15,rail);
    if(detail){
      // The return is in shadow even on the door that has pulled away.
      skin("void",[5,2,0],[5,2,0],(u,v)=>[880+55*u,850+411*v,819]);
      rod("rubber",[937,857,828],[937,1257,828],6,trim);
      for(const y of [966,1224]){
        stamp("rim",[943,y,1953],[0,0,-79],[0,48,0],7,12,[3,1,0]);
        for(const z of [1930,1960])screw([944,y,z],X);
      }
      for(const z of [933,1080]){
        turn("rim",[939,1182,z],X,[[29,-5],[28,5],[15,8]],trim,[3,1,0]);
        screw([945,1182,z+21],X);
      }
      for(const z of [899,1932])rod("rubber",[927,1312,z],[927,1952,z],5,trim);
      for(const y of [1331,1935])rod("rubber",[927,y,896],[927,y,1940],5,trim);
    }
    rod("chrome",[981,1182,920],[981,1182,1093],14);
    for(const z of [933,1080])rod("chrome",[927,1182,z],[984,1182,z],17);
    for(const y of [967,1225])rod("rim",[955,y,1979],[955,y+58,1979],14);
    rod("iron",[937,1395,1869],[1154,1452,1980],11);
    rod("iron",[1154,1452,1980],[1154,1620,1980],12);
    stamp("iron",[1154,1660,1980],[147,0,48],[0,247,0],42,43,[4,2,0],27);
    stamp("chrome",[1154,1660,1935],[-141,0,-46],[0,238,0],41,0,[4,2,0]);
    p.map=q=>q;
    // Continuous rolled corners.
    for(const end of [-1,1])skin("body",[7,4,2],[10,3,1],(u,v)=>{
      const t=u*pi/2;
      return [s*(756+161*Math.cos(t)-45*v**4),392+1648*v,end*(2078+161*Math.sin(t)-107*v**5)];
    });
    // Windscreen posts and seals.
    for(const x of [24,712]){
      rod("body",[s*x,1258,2227],[s*x,2034,2130],50,rail);
      rod("rubber",[s*(x===24?49:688),1308,2245],[s*(x===24?49:688),1955,2164],19,rail);
    }
    for(const [y,z] of [[1313,2246],[1956,2166]])rod("rubber",[s*31,y,z],[s*710,y,z],19,rail);
    rod("iron",[s*537,1270,2287],[s*291,1410,2273],10);
    rod("rubber",[s*114,1378,2267],[s*636,1440,2259],13);
    // Headlamp bucket, crimped surround, fluted lens and turn signal.
    const lamp=(k:string,profile:number[][],steps:Grid,sections:Grid)=>turn(k,[s*601,898,2287],Z,profile,steps,sections);
    lamp("body",[[158,-66],[148,-9],[136,11],[113,13]],ring,[4,2,1]);
    lamp("chrome",[[128,9],[127,28],[114,35],[101,25]],ring,[4,2,1]);
    if(detail){
      for(const d of [-1,1])screw([s*601+d*138,898,2298],Z);
      turn("rubber",[s*601,898,2287],Z,[[130,9],[130,14],[126,16]],[48,16,0],[3,1,0]);
      rod("rubber",[s*56,1325,2258],[s*683,1325,2258],5,trim);
      rod("chrome",[s*108,1387,2275],[s*635,1449,2268],4,trim);
      screw([s*537,1270,2297],Z);
    }
    if(detail){
      // Flutes ground into the lamp face follow its convex profile.
      for(let j=-10;j<=10;j++){
        const radius=9*j,reach=Math.sqrt(98**2-radius**2);
        skin("lens",[3,0,0],[10,0,0],(u,v)=>{
          const x=radius+(u-.5)*3.5,y=(v*2-1)*reach,r=Math.hypot(x,y);
          return [s*601+x,898+y,2343-(r<72?9*r/72:9+(r-72)*21/33)+2*Math.sin(u*pi)];
        });
      }
    }
    lamp("lens",[[105,25],[72,46],[1,55]],ring,[4,2,1]);
    turn("amber",[s*615,1146,2245],Z,[[61,-9],[59,35],[46,51],[1,58]],trim,[3,2,0]);
    stamp("rim",[s*544,543,2310],[91,0,0],[0,208,0],14,163,[3,1,0]);
    // Pair of rear doors with pressed returns and exposed hinges.
    stamp("body",[s*363,1223,-2250],[-717,0,0],[0,1521,0],36,109,[7,3,1],19);
    stamp("cargo",[s*367,1570,-2271],[-562,0,0],[0,601,0],72,24,[5,2,0],11);
    for(const y of [690,1640])rod("rim",[s*706,y,-2281],[s*706,y+109,-2281],21);
    stamp("red",[s*804,769,-2261],[-111,0,0],[0,251,0],32,92,[4,2,1],33);
    rod("rubber",[s*889,2037,-2102],[s*889,2037,2093],19,rail);
  }
  stamp("body",[0,852,2241],[1531,0,0],[0,924,0],47,81,[10,4,1],31);
  stamp("body",[0,1999,2160],[1508,0,0],[0,107,0],19,87,[3,1,1]);
  stamp("void",[0,887,2277],[839,0,0],[0,375,0],47,22,[5,2,1]);
  for(let j=0;j<9;j++){
    const w=385-2*(j-4)**2;
    stamp("rim",[0,728+40*j,2302],[2*w,0,0],[0,15,-7],6,29,[2,1,0]);
  }
  for(const x of [-386,0,386])rod("rim",[x,721,2299],[x,1056,2299],11);
  stamp("plate",[0,571,2344],[433,0,0],[0,118,0],12,16,[2,1,0]);
  if(detail){
    // Emboss the registration. Rounded strokes remain legible from 30 cm.
    const type=[
      [[-21,30],[20,30],[-9,-30]],
      [[-20,16],[-17,25],[-8,30],[9,30],[19,23],[19,10],[-20,-25],[-20,-30],[21,-30]],
      [[-8,-30],[-19,-21],[-19,20],[-9,30],[9,30],[19,21],[19,-20],[8,-30],[-8,-30]],
      [[13,-30],[13,30],[8,30],[-21,-8],[22,-8]],
      [[-13,16],[4,30],[4,-30]], [[-15,-30],[20,-30]]
    ];
    for(const [x,y,z,s] of [[0,571,2346,1],[318,752,-2303,-1]]){
      type.forEach((path,i)=>{
        const points=path.map(([u,v]):V=>[x+s*((Math.min(i,4)-2)*64+u),y+v,z]);
        for(let j=1;j<points.length;j++)rod("legend",points[j-1],points[j],5.4,[7,4,0]);
      });
    }
    for(const s of [-1,1]){
      screw([s*185,578,2345],Z);
      screw([318+s*185,753,-2302],[0,0,-1]);
      for(const [x,y,z,h] of [[0,571,2345,55],[318,752,-2302,64]]){
        rod("rim",[x-207,y+s*h,z],[x+207,y+s*h,z],4,trim);
        rod("rim",[x+s*208,y-h,z],[x+s*208,y+h,z],4,trim);
      }
    }
  }
  rod("chrome",[-121,1179,-2313],[40,1179,-2313],16);
  for(const e of [-1,1])skin("bumper",[18,8,3],[6,3,1],(u,v)=>{
    const t=u*2-1;
    return [968*t,456+139*v+23*t-42*t**8,e*(2320+16*Math.sin(v*pi)-171*t**12)];
  });
  stamp("void",[0,1224,-2221],[-1464,0,0],[0,1645,0],4,0,[1,1,1]);
  stamp("iron",[0,553,0],[1080,0,0],[0,0,-4346],129,194,[3,1,1]);
  // Crown, rain channels, strap rack and a forgotten ranging pole.
  skin("roof",[24,10,5],[26,10,4],(u,v)=>{
    const x=2*u-1,z=2*v-1;
    return [897*x*(1-.056*z**14),2032+143*(1-x**8)*(1-z**14)+8*Math.cos(x*26),2160*z];
  });
  for(const z of [-1570,399]){
    rod("iron",[-911,2226,z],[911,2226,z],21,rail);
    for(const s of [-1,1])rod("rim",[s*885,2037,z],[s*864,2284,z],19,rail);
  }
  rod("staff",[550,2271,-2030],[550,2271,1058],33,rail);
  rod("staff",[653,2271,-1906],[653,2271,1099],28,rail);
  for(const z of [-1553,404])rod("rubber",[482,2308,z],[710,2308,z],24);
  // Cab floor seals against the crowns of the wheel tubs. Keep the side
  // extensions higher than the tyres even with the flattened rear spring.
  for(const s of [-1,1]){
    stamp("dash",[s*709,821,1321],[370,0,0],[0,0,-989],36,32,[4,1,0]);
    stamp("seat",[s*702,703,1843],[404,0,0],[0,351,-145],29,31,[4,1,0]);
    for(const z of [661,2006])
      stamp("dash",[s*687,562,z],[407,0,0],[0,0,-409],21,34,[3,1,0]);
    stamp("dash",[s*383,679,1042],[480,0,0],[0,356,0],20,92,[3,1,0]);
    for(let j=0;j<6;j++)rod("rubber",[s*(666+j*34),826,972],[s*(666+j*34),826,1642],6,stud);
    rod("rim",[s*140,665,1746],[s*213,798,1580],10,stud);
    stamp("rubber",[s*215,809,1577],[88,0,0],[0,72,47],8,19,[2,0,0]);
  }
  stamp("dash",[0,751,2114],[1681,0,0],[0,508,0],46,28,[4,1,0]);
  rod("iron",[180,495,1218],[106,976,1171],12,trim);
  turn("rubber",[106,968,1171],[0,1,0],[[19,-26],[38,6],[29,28],[1,39]],trim,[5,2,0]);
  // A rolled linen field chart and two buckled bands on the dash.
  rod("paper",[-739,1246,1861],[-175,1252,1789],41,trim);
  for(const j of [.18,.82]){
    const x=-739+564*j,z=1861-72*j;
    rod("rubber",[x,1248,z],[x+17,1248,z-2],46,trim);
  }
  turn("seat",[-175,1252,1789],[1,0,-.127],[[41,0],[14,0],[12,-28]],trim,[2,1,0]);
  // Cabin
  stamp("dash",[0,934,541],[1700,0,0],[0,724,0],40,35,[5,2,1]);
  for(const y of [1306,1458,1610,1762])rod("iron",[-826,y,584],[826,y,584],13);
  for(const x of [-740,-640,-540,-440,-340,-240,-140,-40,60,160,260,360,460,560,660,760])rod("rim",[x,1330,570],[x,1960,570],6,stud);
  stamp("dash",[0,1179,1878],[1720,0,0],[0,0,-500],74,234,[4,1,0],49);
  stamp("dash",[0,1049,1631],[-1720,0,0],[0,254,0],29,0,[3,1,0]);
  for(const s of [-1,1]){
    stamp("seat",[s*465,1123,759],[517,0,0],[0,716,-107],88,137,[6,2,0],67);
    stamp("seat",[s*465,846,1053],[500,0,0],[0,0,-526],67,135,[5,2,0],42);
  }
  rod("iron",[472,688,1645],[472,1325,1367],32);
  turn("rubber",[472,1325,1367],[0,1,-.5],[[181,-16],[202,-13],[211,4],[191,21],[173,9],[181,-16]],[28,12,0],[6,3,0]);
  rod("iron",[283,1325,1367],[661,1325,1367],15);
  for(const x of [335,474,615]){
    turn("chrome",[x,1121,1615],[0,0,-1],[[67,-27],[63,15],[56,14]],trim,[3,1,0]);
    turn("dial",[x,1121,1615],[0,0,-1],[[57,11],[1,13]],trim,medium);
    rod("paper",[x,1121,1599],[x-33,1097,1598],3,stud);
    for(let i=0;i<10;i++){
      const t=i*.49-.65;
      rod("paper",[x+42*Math.cos(t),1121+42*Math.sin(t),1600],[x+50*Math.cos(t),1121+50*Math.sin(t),1600],2,stud);
    }
  }
  rod("iron",[-681,281,-1380],[-681,220,-2381],38,trim);
  stamp("plate",[318,752,-2301],[-426,0,0],[0,134,0],10,34,[3,1,0]);
  for(const x of [-592,592]){
    rod("rubber",[x,376,-2277],[x,462,-2241],31);
    rod("rim",[x,457,-2277],[x,612,-2277],40);
  }
  return p.skins;
}
