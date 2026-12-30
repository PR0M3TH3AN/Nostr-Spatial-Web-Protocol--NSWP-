import { mirrored, shineGLSL, seaMirrorLight, seaMirrorPars, seaSkyLight } from "./mirror-light.js";
import {waterLampsGLSL} from "./water-lamps.js";
import { gridGLSL } from "./sea-grid.js";
import { seaGLSL } from "./sea.js";
import { fadeGLSL, reachGLSL } from "./sea-reach.js";
import { rainRingsGLSL } from "./rain-film.js";
import { rippleBuild, ripplePars } from "./ripple-shader.js";

/** From this clarity on (of 1) one sees through the water to where the map's own ground ends. The usual one is .65. */
const clear = ".725";

/**
 * Outside the map nothing lies under the water, and the pale sky behind it would shine through. So the sea has a bed of its
 * own there, and also inside the map wherever one looks out over the edge of the ground: the line of sight goes down from
 * the surface to the border and is still above the ground when it gets there. Half way it must be above the ground too, or
 * the bed would lie over a reef. `depth` gives the still water's depth at a place.
 * Looking for that edge reads the shore's depth twice more for each dot of the sea, so only clear water does it, from a depth
 * fade of about 4.5 m on. In anything murkier the edge can't be seen, and the bed only begins a little inside the border,
 * as the ground stops short of it here and there.
 * The bed comes after everything else and mixes the finished colours, as the screen does with the real ground: mixed as
 * light, the same bed comes out paler.
 */
export const bedGLSL = (at: string, depth: (at: string) => string) => `if(ocean&&!submerged){
          vec2 room=(waterSpan*.5-${at}*-sign(v.xz))/max(abs(v.xz),vec2(.0001));
          float way=min(room.x,room.y),down=way*abs(v.y)-lift,own=1.;
          if(way>0.&&optics.x<${clear})own=smoothstep(-2.5,-1.,max(abs(${at}.x),abs(${at}.y))-waterSpan*.5);
          else if(way>0.&&down>8.5)own=0.;
          else if(way>0.){
            vec2 rim=${at}-v.xz*way,mid=${at}-v.xz*way*.5;
            float low=${depth("rim")},half_=${depth("mid")};
            own=(1.-smoothstep(low,low+.25,down))*(1.-smoothstep(half_,half_+.25,down*.5));
          }
          own*=smoothstep(0.,.3,gl_FragColor.a);
          float over=mix(gl_FragColor.a,1.,own);
          vec3 bed=vec3(.11,.12,.1)*light;
          #ifdef TONE_MAPPING
            bed=toneMapping(bed);
          #endif
          bed=linearToOutputTexel(vec4(bed,1.)).rgb;
          gl_FragColor=vec4(mix(bed,gl_FragColor.rgb,over>0.?gl_FragColor.a/over:1.),over);
        }`;

export const seaVertex = (levels: number) => `
      varying vec3 p,eye;
      varying vec2 slope;
      varying float lift,front;
      ${gridGLSL(levels)}
      ${seaGLSL}
      ${reachGLSL}
      uniform float still,edge;
      void main(){
        vec3 point=gridPoint(position);
        vec2 at=point.xy;
        // A sea that ends with the map ends at its border, an endless one goes on.
        if(!ocean)at=clamp(at,-edge,edge);
        vec2 shore=shoreAt(at);
        // Up a river's mouth the waves die down, and in closed-in water there are none.
        vec2 mine=reachAt(at);
        float swing=mine.x*mine.y;
        float e=max(.3,point.z*.5);
        vec2 x=vec2(e,0.),z=vec2(0.,e);
        // Sharp crests: the water is gathered under them. Less so near land, where the bottom
        // takes over, and not where a river's own surface shows or a sea ends.
        float much=pull[0]>0.?swing*mine.y*mine.y*smoothstep(0.,12.,shore.y):0.;
        if(!ocean)much*=smoothstep(0.,3.,edge-max(abs(at.x),abs(at.y)));
        if(much>0.){
          vec3 to=seaPoint(at,point.z,much);
          vec3 a=seaPoint(at+x,point.z,much)-seaPoint(at-x,point.z,much),b=seaPoint(at+z,point.z,much)-seaPoint(at-z,point.z,much);
          // How steep it is where the points have come to stand.
          a.x+=2.*e;b.z+=2.*e;
          slope=vec2(a.y*b.z-b.y*a.z,b.y*a.x-a.y*b.x)*swing/max(a.x*b.z-a.z*b.x,.2*e*e);
          lift=swing*to.y;
          at+=to.xz;
          shore=shoreAt(at);
        }else{
          lift=swing*seaHeight(at,shore,point.z);
          slope=vec2(seaHeight(at+x,shoreAt(at+x),point.z)-seaHeight(at-x,shoreAt(at-x),point.z),
            seaHeight(at+z,shoreAt(at+z),point.z)-seaHeight(at-z,shoreAt(at-z),point.z))*swing/(2.*e);
        }
        front=shoreFront(shore.y,point.z).x;
        p=vec3(at.x,still+lift,at.y);
        vec4 world=modelMatrix*vec4(p,1.);
        eye=(cameraPosition-world.xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*(viewMatrix*world);
      }`;
export const seaFragment = `
      varying vec3 p,eye;
      varying vec2 slope;
      varying float lift,front;
      uniform sampler2D grain;
      uniform bool submerged;
      uniform float clockS;
      uniform vec2 drift,formation;
      uniform vec3 optics,zenith,skyLight;
      uniform float coverage;
      uniform vec3 waterColor,depthColor,skyTint,cloudTint,ambientTint;
      uniform vec4 surface,sunlight;
      uniform vec2 froth;
      ${seaGLSL}
      ${reachGLSL}
      ${shineGLSL}${waterLampsGLSL}${seaMirrorPars}${rippleBuild?rainRingsGLSL+ripplePars:""}void main(){
        vec2 at=p.xz,mine=reachAt(at);
        if(mine.y<.004)discard;
        float swing=mine.x*mine.y;
        vec2 shore=shoreAt(at);
        float depth=max(0.,shore.x+lift);
        // Fine ripples, two sizes against each other. Far away they are averaged by the graphics card itself.
        vec4 a=texture2D(grain,at*.083+vec2(.021,.012)*clockS),b=texture2D(grain,at.yx*.217-vec2(.017,.033)*clockS);
        vec4 c0=texture2D(grain,at*.61+vec2(-.043,.031)*clockS);
        vec2 ripple=vec2(a.r-b.g,b.r-a.g)*.55+vec2(c0.r-c0.g,c0.g-c0.b)*.34;
        vec3 v=normalize(eye);
        // Far off, a ripple is smaller than a dot of the picture.
        float near=1.-smoothstep(25.,160.,length(eye));
        ripple*=.25+.75*near;
        ${rippleBuild?`// A closed-in lake at the sea's level lies still under this sheet too.
        float pixels=length(fwidth(at));
        vec4 rings=mine.x<.5?rippleNormal(p,pixels):vec4(0.);
        vec3 n=normalize(vec3(-slope.x+ripple.x*surface.x*1.5+rings.x,1.,-slope.y+ripple.y*surface.x*1.5+rings.y));`:
        "vec3 n=normalize(vec3(-slope.x+ripple.x*surface.x*1.5,1.,-slope.y+ripple.y*surface.x*1.5));"}
        if(submerged)n.y=-n.y;
        float face=clamp(abs(dot(v,n)),0.,1.);
        float path=depth/max(.24,abs(v.y));
        float absorb=1.-exp(-path*mix(3.8,.105,sqrt(optics.x)));
        vec3 r=reflect(-v,n);
        vec3 sky=skyTint;
        float glint=0.,glow=0.;
        if(sunlight.w>=0.){
          float h=max(0.,r.y);
          sky=mix(skyTint,zenith,sqrt(h));
          if(coverage>0.&&!submerged){
            // The clouds ride the waves and hardly the ripples, and are soft: else they lie on the slopes as torn grey patches.
            vec3 up=reflect(-v,normalize(vec3(-slope.x+ripple.x*surface.x*.25,1.,-slope.y+ripple.y*surface.x*.25)));
            h=max(0.,up.y);
            vec2 q=up.xz/(h+.12)*skyLight.z;
            q.x=q.x*formation.y+formation.x;
            float weight=smoothstep(.02,.24,h);
            float cloud=textureGrad(grain,q-drift,dFdx(q)*2.+vec2(.1,0.),dFdy(q)*2.+vec2(0.,.1)).r,edge=.79-.6*coverage;
            sky=mix(sky,cloudTint,smoothstep(edge-.16,edge+.26,cloud)*weight*.45);
          }
          // The sun breaks into glints on the ripples, and shines through a wave that stands between it and you.
          vec3 g=normalize(vec3(n.x+(c0.b-.5)*.22,n.y,n.z+(a.b-.5)*.22));
          ${mirrored(`// Low sun catches many small facets at different distances.
          // Widen in elevation, keeping the road narrow across the water.
          vec3 delta=reflect(-v,g)-sunlight.xyz;
          float lowSun=1.-smoothstep(.06,.54,sunlight.y);
          delta.y*=1.-.58*lowSun;
          glint=pow(max(0.,1.-.5*dot(delta,delta)),mix(540.,68.,surface.y))*surface.z*sunlight.w*2.4;
          `,"glint=pow(max(0.,dot(reflect(-v,g),sunlight.xyz)),mix(420.,40.,surface.y))*surface.z*sunlight.w*2.4;\n          ")}glow=pow(max(0.,dot(-v,normalize(sunlight.xyz*vec3(1.,.25,1.)))),3.)*smoothstep(.02,.7,lift)*sunlight.w;
        }
        float mirror=submerged?0.:surface.w*waterShine(face)*(1.-.46*surface.y*surface.y);
        vec3 lampLit,lampGlint;vec2 toward;
        lampsOnWater(p,r,mix(420.,40.,surface.y),lampLit,lampGlint,toward);
        vec3 light=ambientTint;
        light+=lampLit;
        vec3 color=mix(waterColor,depthColor,absorb)*light*(.9+.35*clamp(lift,-.4,.6));
        color+=waterColor*light*glow*.9;
        ${seaSkyLight}if(!submerged){
          lampGlint*=surface.z;
          color+=lampGlint;
          glint=max(glint,max(lampGlint.r,max(lampGlint.g,lampGlint.b)));${rippleBuild?`
          float lit=ringShade(rings,v,(sunlight.w<0.?vec2(0.):sunlight.xz)+toward,pixels);
          vec3 glowing=(waterRoom.x>-1e8?light*.5:skyTint)+lampLit*.6;
          color=mix(color,lit>0.?glowing:depthColor*light*.25,lit>0.?lit*.85:-lit);
          mirror=max(mirror,abs(lit));`:""}
        }
        // Foam is a web of bubbles: thick where the wave falls over, torn into threads as it gets old.
        vec4 d0=texture2D(grain,at*.29+slope*.05+vec2(.011,-.017)*clockS);
        float web=1.-abs(d0.r*2.-1.)*1.6,fine=1.-abs(c0.r*2.-1.)*1.5;
        web=clamp(.58*web+.42*fine,0.,1.);
        // More foam also means that less steep waves carry it. At 55 it is what Palm Bay has.
        float torn=froth.x-.55;
        float thick=froth.x*smoothstep(.3-.4*torn,.75-.45*torn,length(slope))*smoothstep(-.05,.3-.4*max(0.,torn),lift)*.8;
        if(surf.x>0.&&shore.y<30.){
          vec2 wave=shoreWave(at,shore.y);
          wave.x*=swing;
          float high=surf.x*wave.x*(1.-smoothstep(9.,30.,shore.y)),u=wave.y-front+.14;
          // It breaks where the water is no longer deep enough for it.
          float breaking=smoothstep(.55,1.2,high/(.62*max(.02,shore.x)+.12))*smoothstep(0.,.2,high);
          float roll=smoothstep(.02,.09,u)*(1.-smoothstep(.12,.3,u)),trail=smoothstep(.04,.1,u)*(1.-wave.y)*(1.-wave.y);
          thick=max(thick,breaking*max(roll*.95,trail*.9));
          // What ran up the sand lies there as a torn white edge until the next wave takes it.
          // Large maps know the distance to land only every few metres; there the depth tells where the sand begins.
          float sand=max(1.-smoothstep(.4,1.7,shore.y),1.-smoothstep(.05,.24,depth));
          thick=max(thick,optics.y*sand*smoothstep(0.,.15,surf.x*wave.x)*(.95-.4*wave.y));
        }
        // The last hand's breadth before the sand.
        thick=max(thick,optics.y*(1.-smoothstep(.01,.03+.13*optics.y,depth))*.8);
        float open=1.-clamp(thick,0.,1.);
        float foam=smoothstep(open,open+.34,web*.86+.1*b.r)*smoothstep(0.,.12,thick);
        ${seaMirrorLight}// Lit from above like snow: its hollows are blue-grey, never one flat white.
        vec3 bubbles=mix(vec3(.62,.74,.8),vec3(.95,.98,1.),clamp(fine*.7+d0.g*.5-.1,0.,1.))*light*(.78+.22*clamp(dot(n,normalize(sunlight.xyz+vec3(0.,.5,0.)))*1.3,0.,1.));
        color=mix(color,bubbles,foam*.92);
        if(submerged)color=mix(color,depthColor*light,1.-exp(-.11*length(eye)));
        float alpha=1.-(1.-absorb)*(1.-mirror)*(1.-foam)*(1.-min(.9,glint))*(.65+.3*optics.x);
        // Nothing of a sheet that has run dry.
        alpha*=smoothstep(0.,.03,shore.x+lift);
        gl_FragColor=vec4(color,clamp(alpha,0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${bedGLSL("at",(p)=>`shoreAt(${p}).x`)}
        if(parted)${fadeGLSL("mine.y")}
      }`;
