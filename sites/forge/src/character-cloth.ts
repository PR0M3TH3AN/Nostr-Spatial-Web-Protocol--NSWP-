/**
 * Clothes close by: threads from the walls' own cloth sheets, seams with their stitches, darker folds, and places that are worn. No
 * picture for a single character: a garment is known by its finish and by where on the body it is.
 */
import type { ChrFigure, ChrLevel } from "./character-skin.js";
import { closeSlice, closeSpan } from "./close-tiles.js";
import { chrFinishId, chrCorners, chrHolder, chrHollow, chrSmooth, chrTurns, chrWeld } from "./character-fine.js";

type V = readonly [number, number, number];
/** Worn places of somebody who stands and works, millimetres on a body 1.77 m tall: where, how far around, how much. Left and right alike. */
export const chrWear: readonly { place: string; at: V; reach: number; much: number }[] = [
  { place: "knee", at: [122, 495, 85], reach: 75, much: 1 },
  { place: "seat", at: [85, 860, -140], reach: 95, much: 0.75 },
  { place: "thigh", at: [105, 720, 105], reach: 100, much: 0.4 },
  { place: "pocket", at: [150, 905, 95], reach: 48, much: 0.8 },
  { place: "trouser end", at: [130, 270, 0], reach: 80, much: 0.55 },
  { place: "buttons", at: [0, 1110, 145], reach: 60, much: 0.5 },
  { place: "elbow", at: [300, 1120, -80], reach: 65, much: 0.9 },
  { place: "shoulder", at: [185, 1430, -10], reach: 60, much: 0.5 },
  { place: "jacket end", at: [120, 1010, 100], reach: 60, much: 0.45 },
];
/** Where cloth gathers: how far around, and how much. */
export const chrGather: readonly { place: string; at: V; reach: V; much: number }[] = [
  { place: "behind the knee", at: [122, 480, -50], reach: [90, 70, 80], much: 1 },
  { place: "knee", at: [122, 440, 60], reach: [90, 45, 80], much: 0.7 },
  { place: "on the boot", at: [130, 300, 0], reach: [110, 60, 110], much: 1 },
  { place: "groin", at: [60, 800, 90], reach: [90, 60, 80], much: 0.45 },
  { place: "under the seat", at: [80, 780, -120], reach: [90, 50, 80], much: 0.8 },
  { place: "waist", at: [130, 1060, 0], reach: [90, 70, 170], much: 0.8 },
  { place: "armpit", at: [185, 1310, 30], reach: [60, 90, 120], much: 0.9 },
  { place: "elbow", at: [290, 1130, 30], reach: [90, 70, 90], much: 1 },
];
const ball = (p: V, at: V, r: V) => Math.exp(-(((Math.abs(p[0]) - at[0]) / r[0]) ** 2) - ((p[1] - at[1]) / r[1]) ** 2 - ((p[2] - at[2]) / r[2]) ** 2);
const most = (p: V, rows: readonly { at: V; reach: number | V; much: number }[]) =>
  rows.reduce((n, r) => Math.max(n, r.much * ball(p, r.at, typeof r.reach === "number" ? [r.reach, r.reach, r.reach] : r.reach)), 0);

/** Round a garment there is room for a whole number of sheets, so that the threads meet. */
const quarter = 2 * closeSpan;
enum Cut { body = 1, seat, leg, sleeve }
const around = (cut: Cut, [x, y, z]: V) => {
  const s = Math.sign(x) || 1;
  if (cut === Cut.body) return Math.atan2(x / 190, z / 133) / (2 * Math.PI) * 4 * quarter;
  if (cut === Cut.seat) return Math.atan2(x / 190, z / 133) / (2 * Math.PI) * 4 * quarter;
  if (cut === Cut.leg) return Math.atan2(x - s * (146 - 0.055 * y), z) / (2 * Math.PI) * 2 * quarter;
  return Math.atan2(x - s * (224 + 0.283 * (1365 - y)), z + 8) / (2 * Math.PI) * 2 * quarter;
};
const turn = (cut: Cut) => (cut === Cut.body || cut === Cut.seat ? 4 : 2) * quarter;

/** Four numbers a corner: across and up in metres, gathered, worn; and one: which cut, plus how hollow. */
export function chrDress(figure: ChrFigure, level: ChrLevel) {
  const wool=5, linen=6, labels=figure.materials.map(chrFinishId);
  if(!level.surface.some(id=>labels[id]===wool || labels[id]===linen)){
    return {level,extra:new Float32Array(level.surface.length*6)};
  }
  const tall = figure.height / 1.767, weld = chrWeld(level), hollow = chrHollow(level, weld, chrSmooth(level, weld));
  const arm = figure.joints.map((j) => /^(shoulder|elbow|hand)/.test(j.name));
  const at = (i: number): V => [0, 1, 2].map((k) => (level.position[3 * i + k] * 1000) / tall) as unknown as V;
  return chrCorners(level, 6, (_, points) => {
    const finish = labels[level.surface[points[0]]];
    if (finish !== wool && finish !== linen) return points.map(() => [0, 0, 0, 0, 0, 0]);
    const p = points.map(at), y = (p[0][1] + p[1][1] + p[2][1]) / 3;
    const cut = points.some((i) => arm[chrHolder(level, i)]) ? Cut.sleeve : y > 955 ? Cut.body : y > 800 ? Cut.seat : Cut.leg;
    const whole = turn(cut), u = chrTurns(p.map((q) => (around(cut, q) / whole) * 2 * Math.PI)).map((a) => (a / (2 * Math.PI)) * whole);
    return points.map((i, c) => [u[c], p[c][1] / 1000, most(p[c], chrGather), most(p[c], chrWear), cut + (finish === linen ? 8 : 0) + (p[0][0] + p[1][0] + p[2][0] < 0 ? 16 : 0), hollow[i]]);
  });
}

export const chrClothVertex = `
attribute vec4 chrCloth;
attribute vec2 chrCut;
varying vec4 chrWoven;
varying float chrHollow;
flat varying int chrGarment;
`;
export const chrClothSet = "chrWoven=chrCloth;chrGarment=int(chrCut.x+.5);chrHollow=chrCut.y;";
export const chrClothPars = `
uniform highp sampler2DArray chrSheets;
varying vec4 chrWoven;
varying float chrHollow;
flat varying int chrGarment;
// Folds as cloth throws them: long, bent, sharp at the crest. How high, and how that changes along both directions.
// 12.27 and what it goes into: whole folds round a leg.
vec3 chrFold(vec2 p,vec2 k,vec2 l,float bend){
  float w=dot(p,k)+bend*sin(dot(p,l)+1.4*sin(dot(p,vec2(12.27,31.)))),s=sin(w),h=.5+.5*s;
  return vec3(h*h,h*cos(w)*(k+bend*cos(dot(p,l))*l));
}
`;
/** Before the light is worked out: `diffuseColor`, `normal` and `chrRough` get their detail. */
export const chrClothMap = `
// Short hair (including the spider) and hide have no woven seams.
// Follow the rest pose, with the same physical reach as the long coat.
if(chrGain>0. && (surfaceId==4 || surfaceId==7)){
  bool hair=surfaceId==7;
  vec2 at=vec2(restPoint.x+.37*restPoint.z,restPoint.y+.53*restPoint.z);
  vec3 scale=hair?vec3(440.,68.,380.):vec3(325.);
  float grain=fibreNoise(restPoint*scale);
  float visible=1.-smoothstep(.001,.005,length(fwidth(at)));
  float detail=grain*visible*chrGain;
  diffuseColor.rgb*=1.+detail*(hair?.42:.19);
  normal=chrLean(normal,at,detail*(hair?vec2(.42,.03):vec2(.21,-.15)));
  chrRough=clamp(chrRough+detail*.15,0.,1.);
}
if(chrGarment>0 && chrGain>0.){
  vec3 oldDye=diffuseColor.rgb,oldNormal=normal;
  int cut=chrGarment&7;
  bool linen=(chrGarment&8)>0;
  vec2 at=chrWoven.xy;
  float pixel=max(length(dFdx(at)),length(dFdy(at))),gather=chrWoven.z;
  // The threads, and what a hand's width of them looks like.
  float fine=linen?1.7:1.;
  // Folds and seams are available while the wall sheets are arriving.
  bool loaded=textureSize(chrSheets,0).z>${closeSlice("cloth")};
  vec4 thread=loaded?(texture(chrSheets,vec3(at*fine*${1 / closeSpan},${closeSlice("cloth")}.))-128./255.)*2.:vec4(0.);
  vec4 cloud=loaded?(texture(chrSheets,vec3(at*vec2(1.,-1.)*${1 / (2 * closeSpan)},3.))-128./255.)*2.:vec4(0.);
  // Close at the joints, and long ones that hang.
  vec2 own=at+vec2(0.,(chrGarment&16)>0?.371:0.);
  vec3 tight=chrFold(own,vec2(36.8,112.),vec2(-24.5,11.),1.5),loose=chrFold(own,cut==3?vec2(36.8,15.):vec2(24.5,26.),vec2(-12.27,19.),1.3);
  float hang=(cut==1?.35:.5)*(1.-gather);
  float crest=mix(loose.x*.6+.2,tight.x,gather);
  vec2 lean=tight.yz*gather*.0072+loose.yz*hang*.0085;
  float valley=(1.-tight.x)*gather*.46+(1.-loose.x)*hang*.32+max(0.,chrHollow)*.34;
  // Worn where it rubs, on the crests and the edges first, and never evenly.
  float worn=clamp(chrWoven.w*(.75+.6*crest+.9*cloud.b)+max(0.,-chrHollow-.12)*.55*(1.+cloud.b),0.,1.);
  // Seams run up the sides, the front and the back. Two rows of stitches hold the turned edge.
  float side=(fract(at.x*${1 / quarter}+(cut==1||cut==2?.5:0.))-.5)*${quarter},row=min(abs(at.y-1.386),abs(at.y-1.128));
  // A jacket closes in front with buttons, not with a seam.
  if(cut==1 && abs(at.x)<.03)side=.1;
  // A sleeve has its seam on the inner side.
  if(cut==4 && (fract(at.x*${1 / (2 * quarter)}+.5)-.5)*((chrGarment&16)>0?-1.:1.)>0.)side=.1;
  if(cut==1 && !linen && at.y>1.09 && row<abs(side))side=at.y>1.25?at.y-1.386:at.y-1.128;
  bool cross_=cut==1 && !linen && at.y>1.09 && row<=abs(side)+1e-5;
  float run=cross_?at.x:at.y,blur=max(.0011,.75*pixel);
  float groove=exp(-side*side/(blur*blur))*min(1.,.0016/blur);
  float lap=smoothstep(-blur,blur,side)*(1.-smoothstep(.0085-blur,.0085+blur,side));
  float edge=exp(-pow((side-.0088)/blur,2.))*min(1.,.0013/blur);
  float stitch=0.;
  if(pixel<.0032){
    float along=abs(fract(run*200.)-.5),off=min(abs(side-.0022),abs(side-.0066)),soft=max(.00035,.6*pixel);
    stitch=(1.-smoothstep(.00045,.00045+soft,off))*(1.-smoothstep(.30,.30+200.*soft,along))*(1.-smoothstep(.0016,.0032,pixel));
  }
  // A shirt closes with a strip of buttons: one edge lies over the other, and a button sits on it every 8 cm.
  float button=0.,ring=0.;
  if(cut==1 && linen && abs(at.x)<.05 && chrWoven.y>0.){
    float off=abs(at.x)-.015,b=length(vec2(at.x,(fract(at.y*12.5+.35)-.5)*.08)),soft=max(.0004,.7*pixel);
    edge=max(edge,(at.x>0.?1.:.35)*exp(-off*off/(blur*blur))*min(1.,.0016/blur));
    button=1.-smoothstep(.0052-soft,.0052+soft,b);
    ring=max(exp(-pow((b-.0058)/max(.0009,soft),2.)),1.-smoothstep(.0007,.0007+soft,abs(length(vec2(abs(at.x)-.0014,(fract(at.y*12.5+.35)-.5)*.08)))));
  }
  vec3 look=diffuseColor.rgb;
  float light=dot(look,vec3(.3,.6,.1));
  look*=1.+(linen?.50:.72)*thread.b+.20*cloud.b;
  // Dye goes first, and leaves a paler, greyer thread.
  look=mix(look,mix(look,vec3(light),.45)*1.75+.018,worn*.72);
  look*=1.-min(.72,valley)*(1.-.35*worn);
  look*=1.-.62*groove-.42*edge+.07*lap;
  look=mix(look,mix(look,vec3(light),.3)*2.1+.03,stitch*.8);
  look=mix(look,vec3(light)*vec3(1.55,1.45,1.25)+.02,button)*(1.-.5*ring);
  diffuseColor.rgb=look;
  vec2 grain=thread.rg*(linen?.34:.46)*(1.-.4*worn)+cloud.rg*.12-lean;
  vec2 step_=vec2((groove*sign(side)*.5-edge*.45),0.)+vec2(stitch*sign(side-.0044)*.35,0.);
  grain+=cross_?step_.yx:step_;
  normal=chrLean(normal,at,grain);
  // Fuzz takes the light where one looks along it.
  float rim=1.-min(1.,abs(dot(normal,normalize(vViewPosition))));
  diffuseColor.rgb+=(look*.9+.012)*rim*rim*rim*max(0.,1.+thread.b)*(linen?.35:.75)*(1.-worn);
  chrRough=mix(chrRough,mix(chrRough,1.,.7)-.10*worn-.45*button,chrGain);
  diffuseColor.rgb=mix(oldDye,diffuseColor.rgb,chrGain);
  normal=normalize(mix(oldNormal,normal,chrGain));
}
`;
