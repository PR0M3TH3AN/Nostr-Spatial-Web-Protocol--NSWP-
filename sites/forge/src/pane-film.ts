// The same pane UV and world clock drive both eyes. Only reflections bend.
// Transmission is still the ordinary alpha blend over the opaque scene.
export const paneFilm = `
#ifdef FG_PANE_DETAIL
varying vec3 paneRight;
uniform vec3 paneFilm;
uniform float paneTime;
vec2 paneSeed(vec2 cell){
  vec3 s=fract(vec3(cell.xyx+pattern.w)*vec3(.1031,.103,.0973));
  s+=dot(s,s.yzx+33.33);
  return fract((s.xx+s.yz)*s.zy);
}
void paneDetail(vec2 uv,vec3 view,inout vec3 n,inout vec3 dye,inout float rough,inout float opacity){
  // Derivatives outside the detail branches. Let small features fade out
  // before a single pixel contains several beads or fracture lines.
  vec2 footprint=fwidth(uv);
  float pixel=max(.00001,max(footprint.x,footprint.y));
  vec3 x=normalize(paneRight),y=normalize(cross(n,x));
  vec2 tilt=vec2(0.);
  if(paneFilm.y>.5){
    // The narrow green edge and longer tinted path through a thick sheet.
    float angle=1.-clamp(abs(dot(n,view)),0.,1.);
    vec2 border=min(uv,1.-uv);
    float rim=1.-smoothstep(.002,.012+pixel,min(border.x,border.y));
    rim*=1.-smoothstep(.02,.07,pixel);
    dye*=mix(vec3(1.),vec3(.35,.86,.73),max(rim,angle*angle));
    opacity=mix(opacity,1.,max(.58*rim,.35*angle*angle));
    tilt+=.6*rim*(1.-smoothstep(vec2(.002),vec2(.012+pixel),border))*sign(uv-.5);
  }
  float density=clamp(pattern.y*3.,9.,40.);
  float resolution=1.-smoothstep(.12,.44,pixel*density);
  if(paneFilm.x>.5 && resolution>0.){
    // The vertical lanes run at different speeds. Most droplets cling,
    // the rest slide over a thin wet trail. Nothing depends on the camera.
    vec2 grid=uv*density;
    vec2 lane=paneSeed(vec2(floor(grid.x),17.));
    float slide=step(.62,lane.y);
    grid.y+=paneTime*(.17+.27*lane.x)*slide;
    vec2 cell=floor(grid),seed=paneSeed(cell);
    vec2 bead=fract(grid)-.5;
    bead.x-=.54*mix(seed.x-.5,lane.x-.5,slide);
    bead.y-=.30*(seed.y-.5);
    bead.y*=1.-.24*slide;
    float size=.057+.126*seed.y;
    vec2 q=bead/size;
    float d=dot(q,q);
    float wet=resolution*smoothstep(.16,.34,seed.x);
    float drop=(1.-smoothstep(.45,1.,d))*wet;
    float trail=slide*resolution*(1.-smoothstep(.018,.072,abs(bead.x)));
    tilt+=q*drop*1.45;
    rough=mix(rough,.06,max(drop,.27*trail));
    dye+=vec3(.76,.90,1.)*(drop*smoothstep(.18,.69,q.y-q.x)+.04*trail);
    opacity=mix(opacity,1.,.31*drop+.06*trail);
  }
  if(paneFilm.z>.5 && pixel<.028){
    // A stable impact, uneven spokes and short concentric fracture arcs.
    // Use a continuous polar seam and a bounded antialiased line width.
    vec2 point=uv-.5-(paneSeed(vec2(2.,5.))-.5)*.34;
    float radius=length(point);
    float fade=(1.-smoothstep(.32,.58,radius))*(1.-smoothstep(.006,.028,pixel));
    if(fade>0.){
      float turn=atan(point.y,point.x+1.e-6)*.159154943+.5;
      float spokes=turn*11.+.18*sin(turn*18.84956+pattern.w)+.09*sin(radius*46.+turn*31.41593);
      float ring=radius*17.+.29*sin(turn*50.26548)+.12*sin(spokes*6.2831853);
      float edge=(fract(spokes+.5)-.5)*radius*.5712;
      float arc=abs(fract(ring+.5)-.5)*.05882;
      float lines=min(abs(edge),arc+.03*smoothstep(.10,.22,radius));
      float crack=fade*max(1.-smoothstep(.0003,.0017+pixel,lines),1.-smoothstep(.008,.023,radius));
      vec2 grain=paneSeed(vec2(mod(floor(spokes),11.),floor(ring)))-.5;
      tilt+=.12*fade*grain+crack*sign(edge)*vec2(.48,-.26);
      dye=mix(dye,vec3(.92,.98,1.),.80*crack);
      opacity=mix(opacity,.94,crack);
      rough=mix(rough,.5,crack);
    }
  }
  n+=tilt.x*x+tilt.y*y;
}
#endif
`;
