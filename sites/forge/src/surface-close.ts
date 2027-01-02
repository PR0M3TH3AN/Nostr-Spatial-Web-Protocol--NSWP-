import { renderDefaults } from "./render-defaults.js";
import * as T from "three";
import { quality } from "./quality-trials.js";
import { without } from "./light-programs.js";
import { boardSpan, closeSlice, closeSpan, plasterSpan } from "./close-tiles.js";
import { pixelWork } from "./pixel-work.js";
import { questBudget } from "./quest-budget.js";
import { x10Try } from "./address.js";

const pitOptions=x10Try && typeof location!=="undefined" ? new URLSearchParams(location.search).getAll("surfacePits") : [];
const visiblePits=quality.materials>0 || renderDefaults.visiblePits || pitOptions.length===1 && pitOptions[0]==="visible";

// A wall from within arm's reach, on top of the fine sheets (surface-detail.ts):
//
//  micro   a second, four times finer picture of the material: grains, pores, scratches
//  depth   the holes in cast concrete, with real parallax. Each is a plain solid (a cone, half a ball), so where the eye's
//          ray meets it is worked out exactly, in one go: no stepping through a height picture and no texture read. It
//          can't swim or show steps, and the same goes for its shadow
//  lean    light that was baked into a wall knows nothing of its relief. This shades the relief by where the lamps are
//
// All of it fades by distance and by how large it is on the screen, whichever comes first, and what isn't there costs one
// comparison. No texture slot of its own.
const f = (n: number) => n.toFixed(4);

const adjustableDepth = renderDefaults.reliefDepth !== 1 || x10Try;

// Reuse the fourth component of an existing vector. The room controls and
// comparison trials can still replace the original three strengths together.
function strengths() {
  if (!adjustableDepth) return { value: [1, 1, 1] };
  let parts = [1, 1, 1, renderDefaults.reliefDepth];
  return {
    get value() { return parts; },
    set value(next: number[]) { parts = next.length === 3 ? [...next, parts[3]!] : next; },
  };
}

export type ClosePart = "micro" | "depth" | "lean";
export class CloseUp {
  /** Whether walls are built with any of it (FineWalls.closeUp). In every world, from the start: no level and no address asks for it. */
  on = true;
  /** Both programs keep the same inputs while the visitor compares the two looks. */
  static readonly depthScale = adjustableDepth ? "*closeParts.w" : "";
  set enhanced(on: boolean) { this.parallax = on ? 1.4 : 1; }
  get enhanced() { return this.parallax > 1; }
  set parallax(depth: 1 | 1.4 | 2 | 3) { if (adjustableDepth) this.uniforms.closeParts.value[3] = depth; }
  get parallax(): number { return adjustableDepth ? this.uniforms.closeParts.value[3]! : 1; }
  get reachScale() { return this.parallax === 3 ? 1.5 : this.parallax === 2 ? 1.25 : 1; }
  /** All of it, in the kind this device draws. A room's own switches (close-room-stop.ts) change it, and it comes back when one leaves. */
  open(lean: boolean) {
    this.uniforms.closeParts.value = [1, 1, 1];
    this.uniforms.closeCheap.value = lean;
    this.reach = (lean ? .75 : 1) * this.reachScale;
  }
  readonly uniforms = {
    /** How strong each part is: micro, depth, lean. */
    closeParts: strengths(),
    /** Metres from the eye: micro whole and gone, depth whole and gone. */
    closeRange: { value: [.7, 1.7, 1.5, 3] },
    /** Cheaper: only the larger holes, two steps into a joint in place of five, and only two lamps are leant on. */
    closeCheap: { value: false },
    /** Whether the sheets it needs are in the array. */
    closeSheets: { value: false },
  };
  set(part: ClosePart, strength: number) { this.uniforms.closeParts.value[["micro", "depth", "lean"].indexOf(part)] = strength; }
  get(part: ClosePart) { return this.uniforms.closeParts.value[["micro", "depth", "lean"].indexOf(part)]!; }
  /** How far it reaches: 1 as made, 2 twice as far. */
  set reach(n: number) { this.uniforms.closeRange.value = [.7 * n, 1.7 * n, 1.5 * n, 3 * n]; }
  get reach() { return this.uniforms.closeRange.value[1]! / 1.7; }

  static readonly solids = `
${without("cheapClose","const bool closeCheap=true;","uniform bool closeCheap;")}// What the eye's ray meets below a flat surface. q: from the hole's middle to where the ray goes in. s: how far the ray moves
// along the surface for each metre down. Gives where it ends, and how deep, or a depth below 0 if it goes in beside the hole.
vec3 closeCone(vec2 q,vec2 s,float top,float narrow,float deep){
  if(dot(q,q)>=top*top)return vec3(0.,0.,-1.);
  float k=(top-narrow)/deep,a=dot(s,s)-k*k,b=dot(q,s)+top*k,c=dot(q,q)-top*top;
  float h=abs(a)<1e-4?-c/(2.*b):(sqrt(max(0.,b*b-a*c))-b)/a;
  h=h<=0.?deep:min(h,deep);
  return vec3(q+s*h,h);
}
vec3 closeBall(vec2 q,vec2 s,float r){
  float c=dot(q,q)-r*r;
  if(c>=0.)return vec3(0.,0.,-1.);
  float a=dot(s,s)+1.,b=dot(q,s),h=(sqrt(b*b-a*c)-b)/a;
  return vec3(q+s*h,h);
}
vec4 closeHash(vec2 p){
  vec4 q=fract(p.xyxy*vec4(.1031,.1030,.0973,.1099));
  q+=dot(q,q.wzxy+33.33);
  return fract((q.xxyz+q.yzzw)*q.zywx);
}
// One round pit in some of the squares of a grid, clear of the square's edge.
vec4 closePit(vec2 p,vec2 s,float grid,float often,float small,float large){
  vec2 cell=floor(p/grid);
  vec4 r=closeHash(cell+grid*713.);
  if(r.x>often)return vec4(0.,0.,-1.,1.);
  float size=mix(small,large,r.w*r.w*r.w);
  return vec4(closeBall(p-grid*(cell+mix(vec2(.24),vec2(.76),r.yz)),s,size),size);
}
// A wall of bricks, 215 x 65 mm with 10 mm between, each row half a brick on. Gives where the ray ends on the face, 1 in a
// joint, and the brick's number. On the side of a brick it goes on outwards as deep as the ray went, as if that side were folded up: else
// the picture there would be one line drawn out in streaks. Only a ray that goes in over a joint is followed, in five short steps down its 9 mm.
float closeBrickEdge(vec2 p,out float id){
  const vec2 pitch=vec2(.225,.075);
  float row=floor(p.y/pitch.y);
  p.x+=.1125*mod(row,2.)+.012*sin(row*2.4);
  vec2 cell=vec2(floor(p.x/pitch.x),row),q=abs(p-pitch*(cell+.5))-vec2(.1075,.0325)+.007;
  id=cell.x+37.*cell.y+500.;
  // Worn corners, and edges that aren't quite straight.
  return length(max(q,0.))+min(max(q.x,q.y),0.)-.007+.0011*sin(p.x*173.+id)*sin(p.y*211.+id*3.);
}
vec4 closeBricks(vec2 p,vec2 s,out vec2 slope${quality.materials ? ",float eyeDistance,vec2 dx,vec2 dy" : ""}){
  float id,edge=closeBrickEdge(p,id),h=0.,side=0.;
  ${adjustableDepth ? `float deep=.009*closeParts.w;
  // The flat center has neither a joint nor a slope. Stay above the mortar and
  // skip the three other edge evaluations, keeping the same brick number.
  if(edge<=-.005){slope=vec2(0.);return vec4(p,0.,id);}` : "const float deep=.009;"}
  // Seen flat, from further away, there is no way down to follow.
  if(edge>0. && dot(s,s)>0.){
    float was=edge;
    // Keep the steps short in a deeper joint even on the headset.
    float step1=closeCheap${adjustableDepth ? " && closeParts.w<2." : ""}?.5:.2;${quality.materials ? `
    // Invert the local UV Jacobian, so a grazing footprint on one axis
    // cannot hide displacement on the other. Singular maps stay exact.
    float det=dx.x*dy.y-dx.y*dy.x;
    vec2 pixels=deep*vec2(s.x*dy.y-s.y*dy.x,dx.x*s.y-dx.y*s.x);
    if(eyeDistance>1.6 && abs(det)>1.e-12 && dot(pixels,pixels)<.25*det*det)
      step1=${quality.materials===2 ? "1." : "max(step1,1./3.)"};` : ""}
    for(float i=1.;i*step1<1.01;i++){
      float now=closeBrickEdge(p+s*deep*i*step1,id);
      // Back to where between the two steps it went in.
      if(now<=0.){h=deep*step1*(i-now/(now-was));side=h;break;}
      was=now;h=deep*step1*i;
    }
  }else h=0.;
  p+=s*h;
  float on=closeBrickEdge(p,id),other;
  // The face sinks towards its edge, and the mortar lies hollow between the bricks.
  vec2 e=vec2(.0012,0.),way=vec2(closeBrickEdge(p+e.xy,other)-on,closeBrickEdge(p+e.yx,other)-on)/e.x;
  float joint=smoothstep(-.0004,.0012,on);
  slope=-way*(joint>.5?.15+.8*(1.-smoothstep(0.,.004,on)):.7*smoothstep(-.005,0.,on));
  return vec4(p+(side>0.?way/max(length(way),.01)*side:vec2(0.)),joint,id);
}
`;
  /** What a hand left in plaster, on the wall's own metres `p`, so that it never comes again beside itself. `point`: metres in one point of the screen. */
  static readonly trowel = `
void closeTrowel(vec2 p,float point,float near,inout vec4 grain,inout vec2 slope){
  // Where the trowel pressed harder the sand lies deep in the skin and the wall shines a little. Elsewhere the sand stands out.
  float pressed=smoothstep(-.5,.8,sin(p.x*3.7+1.9*sin(p.y*2.3+.7))*sin(p.y*4.9+1.3*sin(p.x*3.1)));
  float sand=mix(1.25,.45,pressed);
  grain*=sand;slope*=sand;
  grain.a+=.22*near*pressed;
  // A pull of the trowel here and there: a shallow hollow, with a thin burr along one side.
  vec2 cell=floor(p*1.6);
  vec4 r=closeHash(cell+41.);
  if(r.x<.62){
    float a=(r.w-.5)*2.2;
    vec2 along=vec2(cos(a),sin(a)),across=vec2(-along.y,along.x),q=p-(cell+mix(vec2(.4),vec2(.6),r.yz))*.625;
    float u=dot(q,along),v=dot(q,across)-(r.z>.5?.55:-.55)*u*u,t=v*360.;
    ${questBudget ? `// Beyond the lip, |t| exceeds 21: even the widest Gaussian is zero in float.
    if(abs(u)<.21 && abs(v)<.06){
    ` : ""}float ends=near*(1.-smoothstep(.10,.21,abs(u)))*(1.-smoothstep(.0025,.0055,point));
    slope-=across*ends*(2.3*t*exp(-t*t)+.2*smoothstep(0.,.003,v)*(1.-smoothstep(.012,.06,v)));
    // The hollow lies a little darker, and its burr is rubbed pale.
    grain.b+=ends*(.16*exp(-(t-1.4)*(t-1.4)*3.)-.2*exp(-t*t*1.6));${questBudget ? "\n    }" : ""}
  }
  // Hair cracks from drying: thin lines that wander, more than a meter apart, and most of their way closed.
  const vec2 b0=vec2(1.3,1.9),b1=vec2(2.9,-2.1),b2=vec2(23.,-17.),b3=vec2(-70.,88.);
  float open=near*smoothstep(.15,.55,sin(dot(p,vec2(2.6,-1.7))+.4));
  if(open>0.){
    // A long bend, and on it two zigzags, some 4 cm and 1 cm: it goes from grain to grain. Together they never turn the line back on itself.
    float w=dot(p,b1)+.8,zig=.012*abs(fract(dot(p,b2))-.5)+.0035*abs(fract(dot(p,b3))-.5);
    vec2 g=b0+.4*cos(w)*b1;
    float steep=length(g),d=sin(dot(p,b0)+.4*sin(w)+zig)/steep+grain.g*.0012,wide=.0002+.0003*r.y*abs(sin(w*5.));
    // Thinner than a point of the screen it gets paler, not wider.
    float line=min(1.,.0006/max(point,.0006))*(1.-smoothstep(wide,wide+max(point*.8,.0003),abs(d)));
    grain.b-=1.1*open*line;
    slope+=g/steep*(open*.4*clamp(d*1600.,-1.,1.)*(1.-smoothstep(.0006,.0018,abs(d))));
  }
}
`;
  static readonly pars = `
uniform ${adjustableDepth ? "vec4" : "vec3"} closeParts;
uniform vec4 closeRange;
uniform bool closeSheets;
${adjustableDepth ? `// A long mortar groove sees less of the sky as its depth increases.
 // For a slot with a 5 mm half width its visible fraction is cos(atan(depth/.005)).
float closeJointLight(float depth){
  float ratio=depth*closeParts.w/.005;
  return 1.-.2*(closeParts.w-1.)*(1.-inversesqrt(1.+ratio*ratio));
}
` : ""}float closeLean=0.;
// Laid on when the room's light has been bent to fit the screen, so that a bright wall keeps its relief: the grain's own tone, and how
// much more or less than a flat wall it gets from the lamps.
float closeTone=1.,closeGain=1.;
// How much of the room's main lamp gets past a hole's rim, and what a wall's relief makes of that lamp against a flat wall.
float closeShade=1.,closeTurn=1.;
// A hole that the ray went into: where it ends from the hole's middle, how deep, and the hole's radius at the top.
vec4 closeHole=vec4(0.,0.,-1.,1.);
// From a direction in view space to the wall's own metres.
vec3 closeA=vec3(0.),closeB=vec3(0.),closeFace=vec3(0.,0.,1.);
${CloseUp.solids}${CloseUp.trowel}`;

  /** After the fine sheet's coordinates and their slopes on the screen. Moves the first, never the second. */
  static get relief() { return CloseUp.holes(pixelWork.oneFrame); }
  private static holes(once: boolean) { return `
  vec2 closeSlope=vec2(0.);
  // The wall's own metres on the screen, before plaster's pattern is bent.
  vec2 closeWallX=dFdx(fineUV),closeWallY=dFdy(fineUV);
  float closeFar=length(vViewPosition),closeDot=${once ? "max(length(sheetX),length(sheetY))*scaleToMetres" : "max(length(fineX),length(fineY))"};
  ${once ? `// The wall's own frame. The pattern's metres here are drawn larger already where the wall's material is.
  vec3 closeBent;
  {
    vec3 n=normalize(vNormal),sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),rx=cross(sy,n),ry=cross(n,sx);
    float det=dot(sx,rx),over=sign(det)/max(abs(det),1.e-10);
    ${questBudget ? "if(fineWeight>0.){" : ""}closeA=(rx*sheetX.x+ry*sheetY.x)*(scaleToMetres*over);
    closeB=(rx*sheetX.y+ry*sheetY.y)*(scaleToMetres*over);${questBudget ? "}" : ""}
    closeBent=(dFdx(forgeHeight)*rx+dFdy(forgeHeight)*ry)*over;
  }` : `vec3 closeSx=dFdx(-vViewPosition),closeSy=dFdy(-vViewPosition);
  vec2 closePx=dFdx(plane),closePy=dFdy(plane);`}
  #ifdef FG_FINE_SKIN
  float closeScale=fineScale;
  #else
  float closeScale=1.;
  #endif
  if(closeSheets && fineWeight>0. && closeFar<closeRange.w){
    closeLean=closeParts.z*(1.-smoothstep(closeRange.z,closeRange.w,closeFar));
    closeFace=normalize(vNormal);
    ${once ? "{" : `vec3 rx=cross(closeSy,closeFace),ry=cross(closeFace,closeSx);
    float det=dot(closeSx,rx);
    if(abs(det)>1e-12){
      // Metres of the pattern: a wall whose material is drawn larger has larger holes too.
      closeA=(rx*closePx.x+ry*closePy.x)/det;
      closeB=(rx*closePx.y+ry*closePy.y)/det;`}
      float deep=closeParts.y*(1.-smoothstep(closeRange.z,closeRange.w,closeFar));
      if(deep>0. && plasterSlot[fineSlot]<-.5 && !boards && !blocks && closeMortar.x<0. && styleId<6. && surfaceKind<8.){
        vec3 v=vViewPosition/closeFar;
        float up=dot(v,closeFace);
        float dirt=deep;
        // The holes go flat with distance and when seen along the wall, and then they are what the coarse picture has.
        deep*=smoothstep(.08,.3,up);
        vec2 s=-vec2(dot(v,closeA),dot(v,closeB))/max(up,.08)${once ? "" : "*closeScale"};
        // The hole of the tie that held the formwork, in the middle of each panel.
        vec2 q=mod(plane,1.)-.53125;
        vec3 tie=closeCone(q,s,.0165,.0115,.024*deep${CloseUp.depthScale});
        if(tie.z>0.){
          closeHole=vec4(tie,.0165);
          if(tie.z<.0238*deep${CloseUp.depthScale})closeSlope=normalize(tie.xy)*3.${CloseUp.depthScale};
          diffuseColor.rgb*=mix(1.,.42,smoothstep(0.,.02,tie.z));
        }else{
          ${questBudget ? "if(dot(q,q)<.0064){" : ""}float ring=length(q);
          // Damp and dirt that ran out of the hole: a soft shade round about, some 8 cm wide.
          diffuseColor.rgb*=1.-.4*dirt*pow(1.-smoothstep(.004,.079,ring),1.6);
          closeSlope=q/max(ring,.001)*deep*.55${CloseUp.depthScale}*(1.-smoothstep(.0165,.0225,ring));${questBudget ? `
          }
          // The first pit is centred between .24 and .76 of an 83 mm cell
          // and has radius at most 8.5 mm. Leave .63 mm of margin
          // for rounding. Beyond 512 m, or with a second grid, keep every cell.
          vec2 rim=abs(fract(plane/.083)-.5);
          if((!closeCheap && closeDot<.0014) || max(rim.x,rim.y)<.37 || max(abs(plane.x),abs(plane.y))>512.){` : ""}
          ${visiblePits ? `// Even the largest pit has faded out once a pixel covers
          // .9 * .0085 metres. A zero-strength hit can still overwrite
          // the cone rim slope inside 22.5 mm, so keep that small disc.
          if(closeDot<.00766 || dot(q,q)<.00051){
          ` : ""}// Stretch depth only. The ray moves farther per unit of sphere depth.
          // Mouth size, threshold for disappearing, and pigment stay the same.
          float crowd=closeHash(floor(plane*1.7)).x;
          vec4 pit=closePit(plane,s${CloseUp.depthScale},.083,.16+.5*crowd,.0022,.0085);
          if(pit.z<0. && !closeCheap && closeDot<.0014)pit=closePit(plane+.37,s${CloseUp.depthScale},.031,.10+.4*crowd,.0008,.0028);
          if(pit.z>0.){
            float seen=deep*(1.-smoothstep(.35,.9,closeDot/pit.w));
            closeHole=vec4(pit.xy,pit.z*seen${CloseUp.depthScale},pit.w);
            closeSlope=seen*pit.xy/max(pit.z,.25*pit.w)${CloseUp.depthScale};
            diffuseColor.rgb*=mix(1.,.62,seen*pit.z/pit.w);
          }${visiblePits ? "\n          }" : ""}${questBudget ? "\n          }" : ""}
        }
        if(closeHole.z>0.)sheetUV+=s*closeHole.z*closeScale*2.;
        ${once ? "" : "closeA*=closeScale;closeB*=closeScale;"}
      }
    }
  }
`; }
  /** In place of a wall's own way to its new normal, where it has no pictures of its own: the frame knows both slopes. */
  static readonly normal = "  normal=normalize(normal-closeBent-(closeA*fineSlope.x+closeB*fineSlope.y));\n";

  /** Inside the fine sheet's own read, where the kind of material is known. */
  static readonly sample = `
    if(closeSheets){${adjustableDepth ? `
      // The rounded masonry lip already fades with fineClose. Add only the
      // extra height, leaving broad material normals and imported maps alone.
      if(blocks || (panels && surfaceKind<6.))fineSlope+=fineEdge*gain*(closeParts.w-1.);` : ""}
      // Cast concrete still shows its holes where one point of the screen is a millimeter or more of the wall. Boards, bricks and plaster have
      // only their grain, so they keep it until such a point covers most of a grain; the sheet's own smaller pictures keep it from flickering.
      bool poured=kind==2. || (kind==1. && !blocks && plasterSlot[fineSlot]<-.5);
      if(brick)poured=false;
      bool wood=kind<.5 && !blocks;
      // A long split or a trowel sweep spans several pores. Filter each by
      // its own width on the surface, even when viewed almost edge on.
      float point=plaster ? max(length(closeWallX),length(closeWallY)) : closeDot;
      float broad=closeParts.x*fineWeight*(1.-smoothstep(.0025,.0055,point));
      bool layered=wood || plaster || brick;
      float reach=layered ? fineWeight : 1.-smoothstep(closeRange.x,closeRange.y,closeFar);
      float near=closeParts.x*reach*(1.-smoothstep(poured?.0006:.0014,poured?.0019:.0034,plaster ? max(length(closeWallX),length(closeWallY)) : closeDot));
      if(near>0. || (broad>0. && layered)){
        // Turned against the fine sheet, so that the two never line up, and stronger where that one is rough. Not wood and cloth: their strokes
        // and threads have a direction, and it is the material's. And sand is never stretched: only the coarse pattern of plaster is bent.
        mat2 turn=!blocks && (kind<.5 || kind>2.5) ? mat2(1.) : mat2(.8,.6,-.6,.8);
        vec2 grainX=plaster ? closeWallX : fineX,grainY=plaster ? closeWallY : fineY;
        vec2 per=wood ? vec2(${f(1 / boardSpan[0])},${f(1 / boardSpan[1])}) : vec2(plaster ? ${f(1 / plasterSpan)} : ${f(1 / closeSpan)});
        vec2 on=(plaster ? fineUV : sheetUV*scaleToMetres)+fineOffset*.37;
        // A board is four metres long. Where the next begins, its strokes begin anew.
        float endAt=9.;
        if(boards && !timberDoor){
          float row=floor((plane.y-.0078125)*4.),run=plane.x*.25-fract(row*.381966+.21);
          endAt=(run-floor(run+.5))*4.;
          on+=fract(floor(run)*vec2(.417,.733));
        }
        float grown=1.;
        if(wood){
          // No tree grows the same twice: the grain drifts across the board, each strip of it is slid along, and some places are calmer.
          on.y+=.035*sin(on.x*2.3+fineOffset.y*40.);
          on.x+=.151*floor(on.y*${f(1 / boardSpan[1])});
          grown=.8+.4*sin(on.x*3.1+fineOffset.x*30.)*sin(on.y*17.+on.x*1.3);
        }
        float slice=(blocks || brick) ? ${closeSlice("brick")}. : (wood ? ${closeSlice("boards")}. : (plaster ? ${closeSlice("plaster")}. : kind+${closeSlice("wood")}.));
        ${adjustableDepth ? `// At zero grain strength wide splits and trowel strokes can still show.
        // Their own reads use explicit gradients, as does this one.
        vec4 grain=vec4(0.);
        if(near>0.){
          grain=` : "vec4 grain="}textureGrad(fineSheet,vec3((turn*on)*per,slice),(turn*grainX)*per,(turn*grainY)*per);
        grain=(grain-128./255.)*(255./127.)*near*grown*(.75+.35*clamp(abs(micro.b)*2.,0.,1.));${adjustableDepth ? "\n        }" : ""}
        if(wood){
          // The same strokes three times as large, for the long splits and wide pores one sees from a step away: there the fine ones are too small.
          vec2 wide=per*.31;
          vec4 split=(textureGrad(fineSheet,vec3(on*wide+vec2(.37,.61),slice),grainX*wide,grainY*wide)-128./255.)*(255./127.);
          // Only what is cut in deep, not the fuzz between.
          float cut=smoothstep(.12,.55,-split.b);
          grain.rgb=grain.rgb*1.25+vec3(split.rg*1.5,split.b*.8)*broad*(.25+.75*cut);
          grain.a-=.3*broad*cut;
        }
        if(brick){
          grain.b+=broad*(.12*closeMortar.y-.16*closeMortar.x);
          grain.a-=.26*broad*closeMortar.x;
        }
        // Along a board the sheet is drawn longer, so what rises there rises more gently.
        if(wood)grain.r*=${f(boardSpan[1] / boardSpan[0])};
        vec2 slope=grain.rg*turn*1.05;${adjustableDepth ? "\n        if(brick || blocks || (poured && styleId<6. && surfaceKind<8. && plasterSlot[fineSlot]<-.5))slope*=closeParts.w;" : ""}
        if(plaster)closeTrowel(fineUV,point,broad,grain,slope);
        closeTone=1.+grain.b*.62;
        if(wood && abs(endAt)<.02){
          // The gap between two boards, their edges broken with a plane, and the end that drank more of the oil.
          float gap=1.-smoothstep(.0007,.0007+max(.0005,finePixel.x),abs(endAt));
          slope.x+=near*sign(endAt)*.55*(1.-smoothstep(.0008,.0045,abs(endAt)));
          closeTone*=1.-near*(.62*gap+.10*(1.-smoothstep(.002,.02,abs(endAt))));
        }
        closeTone=max(.25,closeTone);
        micro.a+=grain.a*.6;
        if(plaster){
          // The same slope, said along the bent pattern, which is what the wall's normal asks for.
          float bend=fineX.x*fineY.y-fineX.y*fineY.x;
          vec2 rise=vec2(dot(slope,grainX),dot(slope,grainY));
          slope=vec2(rise.x*fineY.y-rise.y*fineX.y,rise.y*fineX.x-rise.x*fineY.x)*(sign(bend)/max(abs(bend),1.e-12));
        }
        fineSlope+=slope;
      }
    }
    ${adjustableDepth ? `if(brick && closeParts.w>=2. && closeSheets){
      float depth=.0016*closeMortar.x*closeParts.y*fineWeight*(1.-smoothstep(closeRange.z,closeRange.w,closeFar));
      closeTone*=closeJointLight(depth);
    }` : ""}
    fineSlope+=closeSlope;
`;

  /** The lamps' light on the relief. In the last place, when all the rest of the shader is there. */
  lean(shader: T.WebGLProgramParametersWithUniforms) {
    // With one lamp only, all that a hole does to it is one number, known before the lamps. A broken wall has its own edges to ask.
    const early = pixelWork.oneFrame ? "#ifdef FG_PLACE\n#ifdef FG_CHEAP_CLOSE\n#ifndef FG_DAMAGE\n#define FG_ONE_LAMP\n#endif\n#endif\n#endif" : "", place = "/*faced*/";
    shader.fragmentShader = shader.fragmentShader.replace(place, `
${early}
    #ifdef FG_ONE_LAMP
    if(closeHole.z>0. && fgPlaceRoom>=0){
      vec3 way=normalize(mat3(viewMatrix)*(transpose(mat3(fgRoomInverse))*(fgPlaceLamp(fgPlaceRoom).xyz-fgRoomP)));
      float facing=dot(way,closeFace);
      if(facing>.02)closeShade=1.-smoothstep(.86,1.1,length(closeHole.xy+vec2(dot(way,closeA),dot(way,closeB))/facing*closeHole.z)/closeHole.w);
    }
    #endif`).replace("/*lean*/", `
    #ifdef FG_ONE_LAMP
    float flat1=dot(seenWay,normalize(vNormal));
    closeTurn=clamp(1.+(bent-flat1)/max(flat1,.35),.35,1.7);
    #endif`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_end>", `
    #include <lights_fragment_end>
    #ifdef FG_ONE_LAMP
    if(closeLean>0. && fgPlaceHit && fgPlaceRoom>=0){
      // The same as below, for the main lamp and no other.
      float part=fgPlacePart*fgPlaceLamp(fgPlaceRoom).w,rest=1.-fgPlacePart;
      closeGain=mix(1.,clamp((part*closeTurn*closeShade+rest)/max(part*closeTurn+rest*(.5+.5*closeTurn),.0001),0.,1.8),closeLean);
    }
    #elif defined( FG_PLACE )
    // The light was finished ahead of time, for a flat wall. It says how much of it is the room's main lamp, and the lamp beside that one is
    // near enough to be worked out. The rest comes from everywhere. Both lamps hang still, so this is the same from wherever one looks.
    if(closeLean>0. && fgPlaceHit && fgPlaceRoom>=0){
      float part=fgPlacePart*fgPlaceLamp(fgPlaceRoom).w,rest=1.-fgPlacePart,had=0.,now=0.;
      mat3 toEye=mat3(viewMatrix)*transpose(mat3(fgRoomInverse));
      for(int i=0;i<(closeCheap?1:2);i++){
        vec4 lamp=i==0?fgPlaceLamp(fgPlaceRoom):fgPlaceBeside(fgPlaceRoom);
        if(i==1 && lamp.w<=0.)break;
        vec3 gap=lamp.xyz-fgRoomP,way=normalize(toEye*gap);
        float facing=dot(way,closeFace),relief=1.+(dot(way,geometryNormal)-facing)/max(facing,.35),seen=1.;
        #ifdef FG_DAMAGE
        seen=dmgSeen(way,facing);
        #endif
        // The way back up to this lamp leaves the hole through its side: in the shade of the rim.
        if(closeHole.z>0. && facing>.02)seen*=1.-smoothstep(.86,1.1,length(closeHole.xy+vec2(dot(way,closeA),dot(way,closeB))/facing*closeHole.z)/closeHole.w);
        if(i==0){
          // What the wall's own shader has done with this lamp already (placeWalls).
          float bent=clamp(relief,.35,1.7);
          had=part*bent+rest*(.5+.5*bent);
          now=part*bent*seen+rest;
        }else if(facing>.02){
          float share=min(.9,lamp.w*facing/(dot(gap,gap)*max(dot(fgPlaceLight,vec3(.3,.5,.2))*rest,.0001)));
          now+=rest*share*(clamp(relief,.2,1.8)*seen-1.);
        }
      }
      closeGain=mix(1.,clamp(now/max(had,.0001),0.,1.8),closeLean);
    }
    #elif NUM_POINT_LIGHTS > 0
    if(closeLean>0.){
      float flat0=.0001,bent=.0001;
      bool baked=false,closeEdges=false;
      #ifdef FG_DAMAGE
      closeEdges=true;
      #endif
      #ifdef FG_ROOM_MASK
      baked=fgLit;
      float nearest=length(fgNear.xyz-fgRoomP);
      #endif
      if(baked || closeHole.z>0. || closeEdges)for(int i=0;i<(closeCheap?min(2,NUM_POINT_LIGHTS):NUM_POINT_LIGHTS);i++){
        vec3 way=pointLights[i].position-geometryPosition;
        float away=length(way),facing=dot(way,closeFace)/away;
        if(facing<=.02 || away>=pointLights[i].distance)continue;
        way/=away;
        float power=dot(pointLights[i].color,vec3(.3,.5,.2))*getDistanceAttenuation(away,pointLights[i].distance,pointLights[i].decay);
        float relief=max(0.,dot(way,normal));
        #ifdef FG_ROOM_MASK
        // The sharp shadow's lamp has been laid on the relief already.
        if(fgNearLane>=0 && abs(away-nearest)<.01)relief=mix(relief,facing,fgNearW);
        #endif
        if(!baked)relief=facing;
        #ifndef FG_DAMAGE
        // Along the wall a grain's slope would count for many times its size.
        else if(closeHole.z<=0.)relief=facing+(relief-facing)*min(.75,facing*1.6);
        #endif
        #ifdef FG_DAMAGE
        relief*=dmgSeen(way,facing);
        #endif
        // The way back up to this lamp leaves the hole through its side: in the shade of the rim.
        if(closeHole.z>0.){
          vec2 out2=closeHole.xy+vec2(dot(way,closeA),dot(way,closeB))/facing*closeHole.z;
          relief*=1.-smoothstep(.86,1.1,length(out2)/closeHole.w);
        }
        flat0+=power*facing;
        bent+=power*relief;
      }
      closeGain=mix(1.,clamp(bent/flat0,0.,1.8),closeLean);
    }
    #endif
    `).replace("#include <opaque_fragment>", `
    #ifndef FG_DAMAGE
    // From further off than any of it reaches, a wall is what it was.
    if(closeLean>0. || closeTone!=1.)
    #endif
    {
      float beam=dot(reflectedLight.directDiffuse,vec3(.3,.5,.2)),rest=dot(reflectedLight.indirectDiffuse,vec3(.3,.5,.2));
      outgoingLight*=closeTone*mix(1.,closeGain,beam/max(.0001,beam+rest));
      #ifdef FG_DAMAGE
      outgoingLight*=dmgPaint;
      #endif
    }
    #include <opaque_fragment>`);
  }
}
