import {closeKinds} from "./ground-kinds.js";

// Kind, fractional cover and authored depth. Keep the two largest
// contributions while the ordinary colour stack does its existing walk.
export const groundHead=()=>`
  uniform highp sampler2DArray groundSheet;
  uniform vec2 groundGain;
  uniform vec3 groundBanks;
  const vec2 groundSizes[${closeKinds.length}]=vec2[](${closeKinds.map(k=>"vec2("+k.span+","+k.depth+")").join(",")});
  struct Bed {vec3 rule; vec3 pigment;};
  Bed highBed=Bed(vec3(-1.,0.,0.),vec3(0.)),lowBed=Bed(vec3(-1.,0.,0.),vec3(0.));
  float groundHeight=0.; // metres relative to the drawn surface, always <= 0
  vec2 groundBump=vec2(0.);
  bool groundNear=false;
  void addBed(float id,float w,float amount,vec3 pigment){
    if(!groundNear || w<=.002 || id<0. || amount<=0.)return;
    Bed bed=Bed(vec3(id,w,amount),pigment);
    if(w>highBed.rule.y){lowBed=highBed;highBed=bed;}
    else if(w>lowBed.rule.y)lowBed=bed;
  }
  void coverBeds(float w){
    highBed.rule.y*=1.-w;
    lowBed.rule.y*=1.-w;
  }
  // Rotate the chart, then shear in both directions, continuously in
  // metres. No tile selection or cell edge along a ray. The Jacobian
  // carries the pixel footprint and the view direction through the bend.
  struct Chart {vec2 p; vec2 dx; vec2 dy; vec2 ray;};
  vec2 groundPlane(vec3 p,int axis){
    return axis==1?p.xz:(axis==0?p.zy:p.xy);
  }
  Chart groundChart(int axis,vec3 p,vec3 dx,vec3 dy,vec3 ray){
    mat2 turn=mat2(.8,.6,-.6,.8);
    vec2 q=turn*groundPlane(p,axis);
    vec2 a=q.yx*vec2(1.71,2.03)+q*vec2(.63,-.41);
    vec2 b=q.yx*vec2(.58,.83)-q*vec2(.72,.57);
    vec2 c=.085*cos(a),d=.146*cos(b);
    mat2 j=mat2(1.+c.x*.63-d.x*.72,c.y*2.03+d.y*.83,
      c.x*1.71+d.x*.58,1.-c.y*.41-d.y*.57)*turn;
    return Chart(q+.085*sin(a)+.146*sin(b),j*groundPlane(dx,axis),j*groundPlane(dy,axis),j*groundPlane(ray,axis));
  }
  vec4 groundRead(Chart chart,float kind,vec2 p){
    float scale=1./groundSizes[int(kind)].x;
    return textureGrad(groundSheet,vec3(p*scale,kind),chart.dx*scale,chart.dy*scale);
  }
  // Trace down from the contact plane. Interpolate the two sides of the
  // first crossing, then resample all four channels at the refined point.
  vec4 groundTrace(Chart chart,vec3 rule,float strength,float up,vec4 top){
    float depth=groundSizes[int(rule.x)].y*rule.z*strength;
    if(depth<=0.)return top;
    int steps=4+int(4.99*(1.-up));
    vec2 travel=chart.ray*depth;
    float prev=1.-top.r, t=0.;
    for(int i=1;i<=8;i++){
      t=float(i)/float(steps);
      float gap=1.-groundRead(chart,rule.x,chart.p+travel*t).r-t;
      if(gap<=0. || i>=steps){
        t-=clamp(-gap/max(.00001,prev-gap),0.,1.)/float(steps);
        break;
      }
      prev=gap;
    }
    return groundRead(chart,rule.x,chart.p+travel*t);
  }
  vec2 groundSlope(Chart chart,vec4 texel){
    return (texel.gb-128./255.)*4.*mat2(chart.dx,chart.dy);
  }
  void groundFinish(inout vec3 color,vec3 p,vec3 dx,vec3 dy,float gain,float distanceToEye){
    if(!groundNear || highBed.rule.y<=.002 || gain<=0.)return;
    vec3 n=normalize(groundFace),eye=normalize(groundEye);
    float up=dot(eye,n);
    vec3 ray=n-eye/max(.18,up);
    vec3 axes=abs(n);
    int axis=axes.y>=max(axes.x,axes.z)?1:(axes.x>axes.z?0:2);
    axes[axis]=0.;
    int side=axes.y>=max(axes.x,axes.z)?1:(axes.x>axes.z?0:2);
    float lead=abs(n[axis])-axes[side];
    float facing=smoothstep(.0,.22,lead);
    Chart chart=groundChart(axis,p,dx,dy,ray);
    vec3 a=highBed.rule,b=lowBed.rule;
    vec4 ta=groundRead(chart,a.x,chart.p),tb=ta;
    bool pair=b.y>.002;
    float share=a.y+b.y;
    float h=a.y/share,top=1.;
    if(pair){
      tb=groundRead(chart,b.x,chart.p);
      // At a sand/stone boundary the crests emerge first. The steeper
      // weighting is confined to the transition between the two paints.
      top=smoothstep(.16,.84,h+.44*(ta.r-tb.r));
    }
    float depth=groundGain.y*(1.-smoothstep(1.55,2.5,distanceToEye))
      *smoothstep(.16,.34,up)*facing*(1.-smoothstep(.004,.014,max(length(dx),length(dy))));
    if(pair)depth*=smoothstep(.0,.18,abs(top-.5));
    if(depth>0.){
      vec4 hit=groundTrace(chart,top>=.5?a:b,depth,up,top>=.5?ta:tb);
      if(top>=.5)ta=hit;else tb=hit;
    }
    float va=groundSizes[int(a.x)].y*a.z;
    float vb=pair?groundSizes[int(b.x)].y*b.z:va;
    groundHeight=-gain*share*mix(vb*(1.-tb.r),va*(1.-ta.r),top);
    vec2 slope=mix(groundSlope(chart,tb)*b.z,groundSlope(chart,ta)*a.z,top);
    if(facing<1.){
      Chart other=groundChart(side,p,dx,dy,ray);
      vec2 sa=groundSlope(other,groundRead(other,a.x,other.p))*a.z;
      vec2 sb=pair?groundSlope(other,groundRead(other,b.x,other.p))*b.z:sa;
      slope=mix(mix(sb,sa,top),slope,.5+.5*facing);
    }
    groundBump=slope*(gain*share*.62);
    float tone=mix((tb.a-.5)*min(b.z,1.),(ta.a-.5)*min(a.z,1.),top);
    color*=max(.35,1.+tone*gain*share*facing*1.26);
    if(pair)color=max(vec3(0.),color+(highBed.pigment-lowBed.pigment)*((top-h)*gain*share*facing));
  }
`;

export const groundStart=`
  vec3 groundDx=dFdx(p),groundDy=dFdy(p);
  float groundFade=groundGain.x*(1.-smoothstep(3.7,6.,length(vViewPosition)))
    *(1.-smoothstep(.013,.047,max(length(groundDx),length(groundDy))));
  groundNear=groundFade>0.;
`;

export const oldBeds=`
  float grassKind=forgeKinds.x<0. ? 3. : (forgeKinds.z==3.?1.:(forgeKinds.z<3.?3.:-1.));
  float soilKind=forgeKinds.x>=0. && (forgeKinds.y==0. || forgeKinds.y==4.)?0.:-1.;
  addBed(grassKind,(1.-stone)*(1.-worn),1.,cover);
  addBed(soilKind,(1.-stone)*worn,1.,earth);
  addBed(2.,stone,1.,strata);
`;

export const groundNormal=`
  vec3 gdx=dFdx(-vViewPosition),gdy=dFdy(-vViewPosition);
  if(any(notEqual(groundBump,vec2(0.)))){
    vec3 rx=cross(gdy,normal),ry=cross(normal,gdx);
    float det=dot(gdx,rx);
    normal=normalize(normal-(groundBump.x*rx+groundBump.y*ry)*sign(det)/max(abs(det),1.e-10));
  }
`;
