/**
 * What one particle can be drawn as, besides the round one and the flame that are written out in particles.ts. Each is worked
 * out from its place on the sprite, without a picture to load. The first number of a layer's row says which (`looks`).
 */
export const looksGLSL = `
    vec4 drawLook(vec2 q,float r,float edge,vec2 dx,vec2 dy){
      float kind=look.x, soft=mix(.3,.03,edge), a=0.;
      vec3 c=col.rgb;
      if(kind<2.5){
        // A puff of cloud: a soft ball with bites taken out of it.
        float n=textureGrad(wisps,q*.24+look.w*vec2(7.3,3.1),dx,dy).r-.5;
        a=(1.-smoothstep(edge,.99,r+n*look.z*1.1*(.4+r)))*(1.-smoothstep(.7,1.,r));
        c*=1.+n*look.z*.7;
      }else if(kind<3.5){
        float rim=smoothstep(.45,.86,r)*(1.-smoothstep(.9,.995,r));
        float shine=1.-smoothstep(.0,.05,dot(q-vec2(-.42,.42),q-vec2(-.42,.42)));
        a=max(.1*(1.-smoothstep(.9,.99,r))+.8*rim,shine);
        c=mix(c,vec3(1.),shine);
      }else if(kind<4.5){
        float ray=1.-smoothstep(0.,.05+.05*(1.-edge),abs(q.x*q.y)+.02*r);
        a=max(ray*(1.-r)*(1.-r)*1.3,1.-smoothstep(0.,.09,r));
        a=min(1.,a);
      }else if(kind<5.5){
        // Six arms, each with two side branches.
        float turn=mod(atan(q.y,q.x)+.5236,1.0472)-.5236, far=sqrt(r);
        vec2 arm=far*vec2(cos(turn),abs(sin(turn)));
        float line=1.-smoothstep(.04,.04+.12*soft+.04,arm.y);
        float twig=1.-smoothstep(.035,.09,abs(arm.y-(arm.x-.42)*.75));
        twig*=step(.42,arm.x)*step(arm.x,.72);
        a=max(line,twig)*(1.-smoothstep(.8,.99,r));
      }else if(kind<6.5){
        float half_=.5*(1.-q.y*q.y)*(1.-.35*q.y);
        a=1.-smoothstep(half_-soft*.5,half_+.02,abs(q.x));
        c*=.82+.3*smoothstep(.0,.07,abs(q.x));
      }else if(kind<7.5){
        float far=max(abs(q.x),abs(q.y));
        a=1.-smoothstep(.68-soft,.7,far);
        c*=.86+.14*step(0.,q.x+q.y);
      }else if(kind<8.5){
        // Round at the front, drawn out behind.
        float h=q.y*.5+.5, half_=.95*h*sqrt(max(0.,1.-h));
        a=1.-smoothstep(half_-soft*.6,half_+.02,abs(q.x));
      }else{
        vec2 p=vec2(abs(q.x)*1.1,q.y*1.05+.12);
        float far=length(vec2(p.x,p.y-.55*sqrt(p.x)));
        a=1.-smoothstep(.62-soft,.66,far);
      }
      return vec4(c,a);
    }`;
