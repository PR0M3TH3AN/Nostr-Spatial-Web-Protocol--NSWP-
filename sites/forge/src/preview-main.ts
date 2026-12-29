import {prepareCards} from "./preview-art.js";
import {PreviewPass} from "./preview-opening.js";
import {HemisphereLight} from "three";
import type {UiAction} from "nswp-sdk/ui";
import {startWorld} from "../../shared/world.js";
import {authoring} from "./tools.js";
import {gameInterface} from "./game.js";
import {toolbar} from "./toolbar.js";
import {markBeside} from "./press-beside.js";
import {Forge,WELCOME_AT} from "./forge.js";
import {entryPoint,defaultEntrance} from "./entities.js";
import {previewLevel,cabinDressing} from "./preview-levels.js";
import {localControls,localNotice} from "./preview-offline.js";
import {previewMenu} from "./preview-menu.js";

function basics(f:Forge):UiAction[]{
  const rows:UiAction[]=[
    {id:"forge-undo",label:"Undo",icon:"rewind",act:()=>void f.undo()},
    {id:"forge-redo",label:"Redo",icon:"forward",act:()=>void f.redo()},
    {id:"forge-view",label:()=>f.view.active?"Return to ground":"God’s eye",icon:"look",on:()=>f.view.active,act:()=>f.toggleView()},
    {id:"forge-fit",label:"Fit landscape to view",hidden:()=>!f.view.active,act:()=>{if(!f.lookAtChosen())f.toggleView(true);}},
    {id:"forge-walk",label:"Walk here",hidden:()=>!f.view.active,on:()=>f.view.landing,act:()=>f.walkHere()},
    {id:"forge-reference",label:"Scale figure & XYZ",hidden:()=>!f.view.active,on:()=>f.showScale,act:()=>f.toggleScale()},
    {id:"forge-add",label:"Add ground",hidden:()=>f.panel!=="terrain",on:()=>f.shapingGround,act:()=>f.shapingGround?f.setMode("off"):f.useShape()},
    {id:"forge-dig",label:"Dig",hidden:()=>f.panel!=="terrain",on:()=>f.digging,act:()=>f.digging?f.setMode("off"):f.useDig()}
  ];
  return rows.map(r=>({...r,section:"forge"}));
}

void startWorld({
  lampLight:false,
  lightsLamps:true,
  site:"forge",quiet:true,title:"Forge preview",purpose:localNotice,roomPresence:false,sharedMusic:false,
  comments:false,items:"none",mainDoor:false,doors:[],middle:[0,0],reach:454,manualMusic:true,
  sounds:{music:["/sounds/kit/music/default.ogg","/sounds/kit/music/default-2.ogg"]},
  palette:{ground:0x222222,accent:0xdadada,text:"#f5f5f5"},
  environment:{skyline:false,constellations:false,dust:false},
  welcome:[WELCOME_AT[0],2.4,WELCOME_AT[1]],
  entryPoints:{"main-entrance":entryPoint({...defaultEntrance,x:1650,z:-1350,yaw:320})},
  build(kit){
    localControls(kit);
    const pass=new PreviewPass(kit.scene);
    const c=kit.controls;
    markBeside(c);
    const hands:(XRInputSource|null)[]=[null,null];
    let f:Forge|undefined,tick:((dt:number)=>void)|undefined,loaded=false;
    for(const i of [0,1]){
      const ray=kit.editorXR?.().getController(i);
      ray?.addEventListener("connected",e=>{hands[i]=e.data;});
      ray?.addEventListener("disconnected",()=>{hands[i]=null;f?.disconnectHand(i);});
      ray?.addEventListener("selectstart",()=>f?.blockout.wind.touch());
    }
    for(const o of kit.scene.children)if(o instanceof HemisphereLight||o.name==="environment")o.visible=false;
    void Promise.all([previewLevel("cabin"),kit.stands,prepareCards().catch(()=>{})]).then(async([recipe])=>{
      const editor=f=new Forge(kit,recipe,hands);
      editor.prefix="forge:preview:cabin:";
      editor.pen.open=()=>c.say(localNotice);
      editor.saveNow=()=>c.say(localNotice);
      editor.previewPass=pass;
      editor.fx.models!.previewDressing=cabinDressing(()=>editor.prefix==="forge:preview:cabin:");
      editor.watch(false);
      editor.listenDesk();
      editor.groundOffset=.1;
      editor.blockout.coatings.shade.rooms.expect();
      if(!await editor.build(false))throw Error("Ground could not be built");
      editor.groundOffset=.1;
      editor.group.position.y=-.1;
      editor.blockout.arrive();
      editor.roomLight(true,true);
      pass.fade.arrived(performance.now());
      editor.blockout.coatings.fine!.set(true);
      authoring(kit,editor,basics(editor));
      c.addSection({id:"forge",label:"Editor",note:()=>editor.wrist.hint??(editor.panel==="studio"?"Edit copy · Save on this device":localNotice)});
      c.addSection({id:"world-settings",label:"Settings",icon:"look"});
      c.add({...editor.handButtons.row(),section:"world-settings"});
      c.setPlaying(true);
      const refresh=toolbar(kit,editor);
      const menu=previewMenu(kit,editor);
      c.worldMenu({name:"Forge",icon:"raise",deskArch:true,tabs:["my-worlds","forge","world-settings"]});
      const game=gameInterface(kit,editor);
      tick=dt=>{refresh();menu.frame();game(dt);};
      loaded=true;
      kit.note("forge-ready",true);
      kit.note("picture-ready",true);
      if(location.hostname==="localhost")Object.assign(window,{__previewTrial:{editor,menu}});
    }).catch(error=>{
      loaded=true;
      console.error(error);
      document.body.append(Object.assign(document.createElement("p"),{innerText:"Preview could not open. Reload to try again."}));
      c.say("Preview could not open. Reload to try again.");
    });
    return {
      prepareArrival:()=>loaded,
      jumpEnabled:()=>!!f&&(f.playing||!!kit.briskBody?.())&&!f.usingPrimary&&!f.customMotion,
      feel:()=>f?.brisk?"brisk":undefined,
      swims: () => !!f?.swimsNow,
      get ground(){return f?.ground;},
      shortcuts:()=>!f?.playing,
      leftFree:()=>!f?.pressMeant,
      xrEditor:()=>!f||f.playing?undefined:f.view.active?"overview":f.editing?"tool":"idle",
      editingCanvas:()=>!!f?.hasView,
      holdsStep:()=>!!f?.holdsStep,
      freeCursor:()=>f?.cursorFree??true,
      canStand:(x,z)=>f?.canStand(x,z)??true,
      update(_t,dt){
        if(!f)return;
        f.testClock.frameStart(kit.frameAt||performance.now());
        f.bench?.frame();
        f.skybox.mesh.visible=!f.view.active&&f.skybox.triangles>0;
        f.headsetFrame(dt);
        f.buttonNames(dt);
        f.follow(kit.head,dt);
        f.updateDetail(kit.head,dt);
        f.updateEffects(dt);
        const b=f.blockout,over=f.view.active;
        b.water.update(kit,dt,f.groundOffset,over,b.state.sky,f.busyDrawing);
        b.wind.update(kit,dt,b.planting,over,b.water.submerged,b.state.sounds);
        b.weather.update(kit,dt,b.state.climate,b,over||b.water.submerged,f.groundOffset);
        b.atmosphere.update(dt,c.theme.motion,over,b.water.submerged,b.weather.fog,b.weather.tint,!!b.state.climate,b.wind.vector.value);
        tick?.(dt);
      }
    };
  }
});
