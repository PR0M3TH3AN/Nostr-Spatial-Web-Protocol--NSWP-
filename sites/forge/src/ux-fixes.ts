import type { Keeping } from "./kept-bar.js";
import type { Said } from "./standing.js";

export const uxFixes = { open:true };

// Keep the exit independent of rendering, XR and the editor's own HUD.
export function startupHelp(reason: unknown) {
  const graphics = /webgl|graphics context|3d context/i.test(String(reason));
  return { title: graphics ? "3D drawing is unavailable" : "Forge couldn’t start",
    words: graphics ? "Try a browser with WebGL 2 enabled, or reopen Forge on another device." : "Try opening Forge again or go back to your previous page.",
    retry:"Try again",exit:"Go back" };
}

export function showStartupHelp(reason:unknown) {
  if (!uxFixes.open) throw reason;
  const help=startupHelp(reason);
  const panel=document.createElement("dialog"), title=document.createElement("h2"), words=document.createElement("p");
  panel.id="forge-start-error";
  title.id="forge-start-title";
  panel.setAttribute("aria-labelledby",title.id);
  panel.style.cssText="width:min(25rem,85vw);background:#212121;color:white;font:16px/1.45 system-ui;padding:20px;border:1px solid #777;border-radius:12px";
  title.textContent=help.title;
  words.textContent=help.words;
  const retry=document.createElement("button"), exit=document.createElement("button");
  for(const button of [retry,exit]) button.style.cssText="font:inherit;min-height:44px;margin-right:10px;padding:8px 14px";
  retry.textContent=help.retry;
  retry.onclick=()=>location.reload();
  exit.textContent=history.length>1 ? help.exit : "Open BitPortal";
  exit.onclick=()=>history.length>1 ? history.back() : location.assign("https://bitportal.network/");
  panel.oncancel=e=>e.preventDefault();
  panel.append(title,words,retry,exit);
  document.body.append(panel);
  panel.showModal();
}

export const hudPreviewStyle = `
  @media(min-width:941px){
    aside[aria-label="Game HUD"][data-preview]{
      left:188px;right:calc(clamp(232px,21vw,310px) + 24px);
      top:max(86px,calc(var(--top-height,46px) + 24px));bottom:min(104px,16vh);
      overflow:auto;box-sizing:border-box;
    }
  }
  @media(max-width:940px) and (min-height:501px){
    aside[aria-label="Game HUD"][data-preview]{inset:8px 71px auto 8px;height:145px;overflow:auto;box-sizing:border-box}
  }
`;

export function strokeTip(){
  const key="forge:first-stroke:closed";
  let showing=false,closed=false;
  return {
    start(){
      try { closed ||= localStorage.getItem(key)==="1"; } catch { /* session only */ }
      showing=!closed;
    },
    get active(){return showing;},
    words(status?:string){return showing ? "Choose Raise and drag a hill. Undo takes it back. "+(status || "Find saves in My Worlds.") : "";},
    dismiss(){
      showing=false;
      closed=true;
      try { localStorage.setItem(key,"1"); } catch { /* session only */ }
    },
  };
}
export const firstStroke=strokeTip();


export function noticeAt(x:number,y:number,w:number,h:number,width:number,height:number,saveTop:number){
  const left=x+18+width>w-8?x-width-18:x+18;
  const top=y-height-24<76?y+24:y-height-24;
  return {left:Math.max(8,Math.min(w-width-8,left)),top:Math.max(8,Math.min(Math.min(h,saveTop)-height-8,top))};
}

/** A recovery landscape is a stand-in until the first successful edit or load.
 * Keep that fact on both versions of the existing save line. Never change the
 * name in the library or prompt the guest to back up a world that did not load.
 */
export function installRecoveryNotice(f:{recipe():object;keeping?:Keeping}, reason:string) {
  const normal=f.keeping;
  if(!uxFixes.open || !normal)return;
  const temporary=f.recipe();
  const warning:Said={
    name:"World didn’t open", line:"Temporary landscape · Edits start a new save",
    more:reason+" Open My Worlds to choose another world.", warn:true, where:"look", presses:[],
  };
  // A new recipe takes over only when the editor has installed it. Identical
  // bytes in a subsequently opened world do not make it a recovery world.
  let showing=true;
  function active(){
    if(f.recipe()===temporary)return showing;
    if(f.keeping===notice)f.keeping=normal;
    return false;
  }
  const notice:Keeping={
    ...normal,
    said(){
      const status=normal.said();
      showing=!!status && !status.warn && !status.two && !status.also;
      return active()?warning:status;
    },
    untold:()=>!active() && normal.untold(),
    tell:()=>active()?"":normal.tell(),
    press:p=>active()?false:normal.press(p),
  };
  f.keeping=notice;
}
