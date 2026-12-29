// Trial host only. A builder can inspect its own work but cannot move the visitor or set room-light switches.
import {judgePixels} from "../sites/forge/src/agent-pixels.mjs";

export async function prepareRoom(page){
  await page.evaluate(()=>{
    const f=window.__forge.theForge();
    if(!f.roomLight)throw Error("Join codex-room-light 6078ecbe and rebuild the light worker.");
    f.roomLight(false);
  });
}

export async function enterRoom(page,x,z){
  await page.evaluate(([x,z])=>{
    const f=window.__forge.theForge();
    window.__nswpTest.teleport(x,z);
    f.blockout.arrive?.();
    f.roomLight(true,true);
  },[x,z]);
  await page.waitForFunction(([x,z])=>{
    const f=window.__forge.theForge(),b=f.blockout,r=b.coatings.shade.rooms;
    if(r.failed||f.fx.probe.auto?.error)throw Error("Room light or reflection failed");
    // A previous room may still report ready on the frame of a teleport.
    const room=r.live?.interior;
    if(!room||Math.abs(x-room.centre[0])>room.half[0]||Math.abs(z-room.centre[2])>room.half[2])return false;
    return !b.arriving && !f.settling && !b.coatings.fine?.preparing && !b.coatings.fine?.coats?.preparing && f.roomLight() &&
      r.detail && r.enabled && r.bounce && r.reflections && r.ready &&
      r.uniforms.fgRoomIndirect.value;
  },[x,z],{polling:40});
  return page.evaluate(()=>{
    const f=window.__forge.theForge(),r=f.blockout.coatings.shade.rooms;
    return {eye:f.localEye.toArray(),focus:r.live.focus,bounce:r.uniforms.fgRoomIndirect.value,
      fade:r.uniforms.fgRoomFade.value,reflection:f.fx.probe.uniforms.roomMix.value};
  });
}

// Inspect the exact PNG saved for the person, after timing. The camera is never borrowed for this test.
export async function finishedFrame(page,path){
  const png=await page.screenshot({path});
  const encoded=await page.evaluate(async bytes=>{
    const blob=new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:"image/png"});
    const pic=await createImageBitmap(blob),ctx=new OffscreenCanvas(pic.width,pic.height).getContext("2d");
    ctx.drawImage(pic,0,0);
    const {data}=ctx.getImageData(0,0,pic.width,pic.height);
    pic.close();
    let text="";
    const row=new Uint8Array(12288);
    let p=0;
    for(let i=0;i<data.length;i+=4){
      row[p++]=data[i];row[p++]=data[i+1];row[p++]=data[i+2];
      if(p===row.length){text+=String.fromCharCode(...row);p=0;}
    }
    return btoa(text+String.fromCharCode(...row.subarray(0,p)));
  },png.toString("base64"));
  return judgePixels(Buffer.from(encoded,"base64"));
}
