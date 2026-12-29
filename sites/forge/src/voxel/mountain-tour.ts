import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import { Crags } from "../crags.js";
import { viewCentre } from "../editor-eye.js";
import { RockTool } from "../rock-tool.js";
import { TransformHandles } from "../transform-handles.js";
import { MountainTable } from "./mountain-table.js";

type Step=(redo:boolean)=>void;
type Grip={id:number; plane:number; originY:number; hand?:number};

/** Lazy, self-contained stop. Only the host mounts the group and routes
 * controller/desk input. No listener, clock, camera move or world access. */
export function createLandformsTour(refresh:()=>void=()=>{}){
  const root=new T.Group(),table=new MountainTable(),crags=new Crags(root);
  const handles=new TransformHandles(),eye=new T.Vector3(),scale=new T.Vector3();
  const ray=new T.Ray(),inverse=new T.Matrix4(),tip=new T.Vector3();
  const steps:Step[]=[];
  let cursor=0,disposed=false,camera:T.Camera|null=null,xr=false;
  let grip:Grip|undefined,example:number|undefined,notice="";
  root.name="forge-tour-landforms";
  root.scale.setScalar(.01);
  const base=new T.Mesh(new T.BoxGeometry(128.4,2,88.4),
    new T.MeshStandardMaterial({color:0x31383f,metalness:.34,roughness:.58}));
  base.position.y=-3;
  const marker=new T.Mesh(new T.RingGeometry(1.03,1.38,32).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xffe5a1,side:T.DoubleSide,depthWrite:false,toneMapped:false}));
  marker.name="forge-tour-aim";
  marker.visible=false;
  root.add(base,table.mesh,marker);

  const changed=()=>{if(!disposed)refresh();};
  function remember(step:Step){
    steps.splice(cursor);
    steps.push(step);
    if(steps.length>24)steps.shift();
    cursor=steps.length;
  }
  const blockout={soil:table.soil,halfExtent:table.reach,terrainRevision:0,
    interval:250,free:false,water:{crags}};
  const rocks=new RockTool({
    group:root,blockout,handles,panel:"terrain",
    get editorCamera(){return camera;},
    get inXR(){return xr;},
    get ready(){return !disposed;},
    get busyDrawing(){return handles.dragging||rocks.drawing;},
    setMode(){marker.visible=false;},note:changed,rockStep:remember,
    refuse(why){notice=why;changed();},
  },changed,4800);

  table.onChange=()=>rocks.followBed();
  function land(){remember(table.release());}

  function cancel(){
    if(disposed)return;
    const playing=example!==undefined;
    example=undefined;
    grip=undefined;
    handles.cancel();
    rocks.cancel();
    rocks.hover(null);
    if(playing)rocks.close();
    table.cancel();
    marker.visible=false;
    notice="";
    changed();
  }
  function undo(){
    if(disposed)return;
    if(grip||example!==undefined)return cancel();
    if(cursor){steps[--cursor](false);notice="";changed();}
  }
  function redo(){
    if(disposed||grip||example!==undefined||cursor>=steps.length)return;
    steps[cursor++](true);
    notice="";
    changed();
  }
  function mountain(){
    rocks.close();
    notice="";
    changed();
  }

  // One optional walk-through on the untouched table. It follows the
  // same press, absolute lift, path, rock placement and undo as a hand.
  const demoPoint=(x:number,z:number)=>tip.set(x,table.soil(x*1000,z*1000)/1000,z);
  function demonstrate(){
    if(disposed||grip||steps.length||example!==undefined)return;
    example=0;
    mountain();
    table.begin(demoPoint(-33,-7),.01,0);
    changed();
  }
  function advance(dt:number){
    const last=example!,t=example=last+Math.max(0,Math.min(dt,.1));
    if(last<1.7){
      // Lift past the intended summit, then lower the hand a little.
      const y=.173*T.MathUtils.smoothstep(t,0,1.18)-.052*T.MathUtils.smoothstep(t,1.18,1.7);
      table.move(null,y);
    }
    if(last<1.7&&t>=1.7)changed();
    if(t>1.7&&last<4.1){
      if(last<2.9&&t>=2.9)table.move(demoPoint(0,-16));
      const u=Math.min(1,(t-1.7)/2.4);
      table.move(demoPoint(-33+66*u,-7-9*(1-Math.abs(2*u-1))));
    }
    if(last<4.1&&t>=4.1){land();changed();}
    if(last<4.65&&t>=4.65){
      rocks.open();
      rocks.hold(rocks.choice(3));
    }
    if(t>=4.65){
      const u=T.MathUtils.smoothstep(t,4.65,5.65);
      const p=demoPoint(27-12*u,21);
      if(t<5.65)rocks.hover(p.setY(p.y+9*(1-u)));
      else{
        rocks.begin(p);
        rocks.end();
        example=undefined;
        changed();
      }
    }
  }

  function local(world:T.Ray){
    root.updateWorldMatrix(true,false);
    inverse.copy(root.matrixWorld).invert();
    return ray.copy(world).applyMatrix4(inverse);
  }
  function aim(world:T.Ray){
    const r=local(world),p=table.aim(r);
    return rocks.active?rocks.aim(r.origin,r.direction,p):p;
  }
  function press(id:number,world:T.Ray,handY?:number){
    if(disposed||grip||example!==undefined||!Number.isFinite(id))return false;
    if(handY!==undefined&&!Number.isFinite(handY))return false;
    marker.visible=false;
    notice="";
    if(rocks.active&&!rocks.inHand&&handles.point(world,id,true)){
      grip={id,plane:0,originY:0};
      return true;
    }
    const p=aim(world);
    if(!p)return false;
    if(rocks.active){
      rocks.begin(p); // Selection owns its release too, even without a drag.
    }else{
      root.getWorldScale(scale);
      table.begin(p,scale.y,handY);
    }
    grip={id,plane:p.y,originY:ray.origin.y,hand:handY};
    changed();
    return true;
  }
  function move(id:number,world:T.Ray,handY?:number){
    if(disposed||example!==undefined||handY!==undefined&&!Number.isFinite(handY))return;
    if(!grip){
      if(rocks.active&&!rocks.inHand&&handles.point(world,id))return;
      const p=aim(world);
      if(rocks.active)rocks.hover(p);
      else{
        marker.visible=!!p;
        if(p){
          table.prime(p);
          marker.position.copy(p);
          marker.position.y+=.18;
        }
      }
      return;
    }
    if(grip.id!==id)return;
    if(handles.owns(id))return handles.move(world,id);
    if(rocks.drawing){
      const p=aim(world);
      if(p)rocks.move(p);
      return;
    }
    if(!table.active)return;
    // Lock the aim plane and the ray origin's height while lifting. The
    // moving crest cannot grab its own ray and pull the range off course.
    const r=local(world);
    if(grip.hand!==undefined)r.origin.y=grip.originY;
    const distance=(grip.plane-r.origin.y)/r.direction.y;
    const p=distance>0&&Number.isFinite(distance)?r.at(distance,tip):null;
    table.move(p&&Number.isFinite(table.soil(p.x*1000,p.z*1000))?p:null,handY);
  }
  function release(id:number){
    if(disposed||grip?.id!==id)return false;
    grip=undefined;
    if(handles.owns(id))handles.end(id);
    else if(rocks.drawing)rocks.end();
    else if(table.active)land();
    changed();
    return true;
  }
  function wheel(steps:number){
    if(!grip||!table.active||!Number.isFinite(steps))return false;
    table.wheel(steps);
    return true;
  }
  function frame(view:T.Camera,inXR:boolean,seconds=1/72){
    if(disposed)return;
    camera=view;xr=inXR;
    if(example!==undefined&&Number.isFinite(seconds))advance(seconds);
    viewCentre(view,eye);
    root.worldToLocal(eye);
    crags.viewer(eye);
    if(rocks.active)rocks.handles(false);
  }
  function hint(){
    if(notice)return notice;
    if(example!==undefined)return example<1.7?"Lift, then lower your hand.":example<4.65?
      "Sweep sideways to join the summits.":"Place a rock at the foot of the range.";
    if(rocks.active&&rocks.inHand)return rocks.group?"Drag to paint a group.":"Point and press to place your rock.";
    if(rocks.active)return rocks.selected?
      "Move with the arrows. Turn with the violet ring. Resize with the gold handle.":
      "Choose a picture, then point and press to place your rock.";
    return xr?"Hold the trigger and lift. Sweep sideways for a range.":
      "Hold the mouse button and turn the wheel to lift. Drag for a range.";
  }
  const actions:UiAction[]=[
    {id:"fg-tour-show",label:"Show me",act:demonstrate,hidden:()=>!!steps.length||!!grip||example!==undefined},
    {id:"fg-tour-mountain",label:"Mountain",icon:"raise",act:mountain,on:()=>!rocks.active},
  ];
  rocks.actions(row=>{
    if(row.id==="fg-rock-visit")return;
    actions.push({...row,id:row.id.replace(/^fg-/,"fg-tour-")});
  });
  for(const action of actions){
    const run=action.act,hidden=action.hidden;
    action.hidden=()=>disposed||example!==undefined||!!hidden?.();
    action.act=()=>{
      if(disposed||grip||example!==undefined||action.hidden?.())return;
      notice="";
      return run();
    };
  }
  actions.push({id:"fg-tour-note",label:"Try it here. Your world stays as you left it.",kind:"line",act(){}},
    {id:"fg-tour-undo",label:"Undo",act:undo,hidden:()=>!cursor&&!grip&&example===undefined},
    {id:"fg-tour-redo",label:"Redo",act:redo,hidden:()=>cursor===steps.length||!!grip||example!==undefined});

  function dispose(){
    if(disposed)return;
    disposed=true;
    handles.cancel();
    root.removeFromParent();
    root.traverse(o=>{
      if(o instanceof T.Mesh||o instanceof T.Line||o instanceof T.Sprite){
        // Sprites share Three's built-in geometry.
        if(!(o instanceof T.Sprite))o.geometry.dispose();
        else o.material.map?.dispose();
        o.material.dispose();
      }
    });
    root.clear();
    steps.length=0;
    cursor=0;
    table.onChange=undefined;
    camera=null;grip=undefined;example=undefined;
  }
  return {root,actions,frame,press,move,release,wheel,cancel,undo,redo,demonstrate,dispose,
    get hint(){return hint();},
    get owner(){return grip?.id;},
    get showing(){return example!==undefined;},
    get rockCount(){return rocks.state.list.length;},
    get canUndo(){return !disposed&&(!!cursor||!!grip||example!==undefined);},
    get canRedo(){return !disposed&&cursor<steps.length&&!grip&&example===undefined;},
  };
}
