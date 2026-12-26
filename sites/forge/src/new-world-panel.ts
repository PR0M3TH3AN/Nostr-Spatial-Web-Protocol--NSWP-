import type { Controls } from "nswp-sdk/ui";
import { turnModel } from "./elevation-controls.js";

export const makerStyle=`
:host{inset:3dvh max(72px,3vw);margin:auto;width:auto;max-width:1550px;max-height:none;background:#202020;box-shadow:0 0 0 100vmax #101215a8,0 12px 60px #0007}
:host([data-door]){width:auto}
*{box-sizing:border-box}
header{flex:none;padding:10px 18px}
header strong{font-size:18px}
button,input{min-height:44px}
button{border-radius:9px}
main{flex:1;min-height:0;padding:16px 22px}
main button[aria-pressed=true],main button[aria-pressed=true]:hover{color:#eee;background:#292f30;border-color:#6ae5cc}
main button[data-tone=primary]{background:#eee;color:#171717;font-weight:650}
main.gallery{display:grid;grid-auto-rows:max-content;gap:13px;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));align-content:start}
.gallery p,.gallery [data-id=fg-worlds-home]{grid-column:1/-1}
.gallery [data-id=fg-landscapes]{font-size:22px;color:#fff;margin:0}
.gallery button.world,main.library button.world{display:flex;gap:10px;margin:0;flex-direction:column;align-items:stretch;text-align:left;padding:0 0 12px;background:#292929;border:1px solid #414141;overflow:hidden}
main.gallery button.world{min-height:max-content;align-self:stretch}
main.gallery button.world canvas{height:clamp(116px,17dvh,215px);object-fit:contain}
main.gallery button.world span{flex:none;line-height:1.35}
.gallery button.world:hover,main.library button.world:hover{border-color:#8a9b98;background:#343737}
.gallery button.world canvas,main.library button.world canvas{width:100%;max-width:none;border-radius:0;background:radial-gradient(ellipse at center,#35424b,#192127)}
.gallery .world span,.library .world span,.library .world em{padding:0 13px}
main.maker{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(355px,1fr);grid-template-rows:1fr auto;gap:0 20px;overflow:hidden;padding-bottom:0}
.maker section,.maker article{overflow-y:auto;min-height:0;overscroll-behavior:contain;scrollbar-width:thin}
.maker article{padding:0 12px 20px 2px}
.maker section{display:flex;flex-direction:column;gap:7px;padding-right:6px}
.maker section>*{flex:none}
.maker section>div,.maker article>div,.maker footer{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.maker [data-id=fg-choose-landscape],main [data-id=fg-worlds-home]{background:transparent;color:#d1d9db;width:auto;justify-self:start;font-weight:600}
.maker [data-id=fg-choose-landscape]{font-size:17px}
.maker section .world[data-id=fg-terrain-preview]{display:grid;place-items:center;flex:1 0 190px;min-height:0;overflow:hidden;position:relative;padding:0;cursor:grab;touch-action:none;background:radial-gradient(ellipse at 50% 44%,#35424b,#161f25)}
.maker section .world[data-id=fg-terrain-preview] canvas{position:absolute;width:100%;height:100%;object-fit:contain;max-width:none}
.maker section .world span{display:none}
.maker section .world::after{content:"Drag or use arrow keys";position:absolute;bottom:8px;left:12px;font-size:12px;color:#c2cdcf}
.maker section p{margin:0 4px}
.maker section form{flex:1 1 160px;width:auto;margin:0;padding:0}
.maker section form label{display:inline-block;margin:0 6px 0 0}
.maker section form{display:flex;align-items:center;min-width:208px}
.maker section form input{min-width:110px;flex:1}
.maker .sizes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.maker .sizes button{height:100%;text-align:center;padding:6px 4px;font-size:14px}
.maker .sizes button small{display:block;margin:0;color:#cbcece;font-size:12px}
.maker .sizes [aria-pressed=true],.maker .sizes [aria-pressed=true]:hover{color:#92edd8}
/* Small is one press away already. */
.maker .sizes [data-id=fg-world-size-reset]{display:none}
.maker .caption p{flex:1}
.maker [data-id=fg-reset-view]{background:none;color:#bde5db;font-size:13px}
.maker article .terrain{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 14px}
@media(min-width:821px) and (max-width:1140px){.maker article .terrain{grid-template-columns:1fr}}
.maker article .terrain .adjust{min-width:0}
.maker article .terrain .adjust label{min-height:20px}
.maker article .terrain .adjust .slider-steps{min-width:0}
.maker article .switches:empty{display:none}
.maker .adjust input{min-width:0}
.maker [data-id=fg-new-elevation-graph]{max-height:clamp(200px,30dvh,315px);object-fit:fill}
.maker .adjust>button:hover{background:#363938}
.maker footer [data-id=fg-reset-all]{background:transparent;color:#ccc}

.maker section input:not([type=range]){font-variant-numeric:tabular-nums;width:calc(100% - 52px)}
.maker .adjust{display:grid;grid-template-columns:1fr auto;gap:0 4px;align-items:center}
.maker .adjust label{font-size:14px;color:#eee;margin:4px 0;font-variant-numeric:tabular-nums;grid-column:1/-1}
.maker .adjust .slider-steps{grid-column:1}
.maker .adjust button,.maker .switches button{min-width:44px;text-align:center}
.maker .adjust>button{grid-column:2;grid-row:2}
.maker [data-id$="-reset"]:not([data-id=fg-new-elevation-reset],[data-id=fg-seed-reset]){background:none;color:#a8bcb9;font-size:20px}
.maker .switches{margin-top:10px}
.maker .switches [role=switch]{flex:1;background:transparent;white-space:nowrap;padding:5px}
.maker [role=switch]::before{content:"";display:inline-block;vertical-align:middle;width:36px;height:22px;border-radius:15px;margin-right:8px;background:radial-gradient(circle at 11px,#ccc 7px,transparent 8px),#53585a}
.maker [aria-checked=true]::before{background:radial-gradient(circle at 25px,#202020 7px,transparent 8px),#6ae5cc}
.maker [data-id=fg-new-curve]{margin:18px 0 8px;font-size:15px;color:#eee}
.maker .shapes button{padding:6px 7px;font-size:13px}
.maker article canvas[data-elevation]{max-width:480px;margin-inline:auto!important}
.maker footer{grid-column:1/-1;padding:10px 0;border-top:1px solid #424242}
.maker footer p{margin:0;flex:1 1 120px}
.maker footer button{padding-inline:20px}
.maker [data-id=fg-seed-issue],.maker [data-id=fg-landscape-details][data-warn]{color:#ffca73}
@media(max-width:820px){
 :host{inset:0;width:auto;max-width:none;height:100dvh;border:none;border-radius:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
 header{padding:6px 12px}header b{display:none}
 :host([data-mark="top-right"]) header{padding-right:76px}
 :host([data-mark="top-left"]) header{padding-left:76px}
 :host([data-mark^="bottom"]) {padding-bottom:calc(env(safe-area-inset-bottom) + 72px)}
 main.gallery button.world canvas{height:auto;aspect-ratio:280/202}
 main{padding:10px}
 main.gallery{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 .gallery .world span,.library .world span{font-size:14px;padding:0 8px}
 main.maker{display:flex;flex-direction:column;gap:6px}
 .maker section{flex:none;padding:0;overflow:visible;gap:3px}
 .maker section .world[data-id=fg-terrain-preview]{flex:0 0 clamp(110px,25dvh,270px)}
 .maker article{flex:1;padding:0 4px 12px}
 .maker footer{flex:none;padding:6px 0}
 .maker footer button{padding-inline:9px}
 .maker article>div{margin-bottom:7px}
 .maker article .terrain{display:block}
 .maker article .sizes{display:grid}
 .maker .sizes button{font-size:13px}
 .maker .sizes button small{font-size:11px}
 .maker section .world::after{content:"Drag to turn"}
 .maker article form{display:flex;align-items:center;padding:0;margin:0;gap:6px;flex:1 1 190px;width:auto}
 .maker article form input{min-width:0;flex:1}
 .maker .adjust>button{padding-inline:6px}
 .maker .switches{gap:1px}
 .maker [data-id=fg-choose-landscape]{font-size:14px}
 .maker section p{font-size:12px}
}
@media(max-height:530px){main.maker{overflow:auto;display:block}.maker article,.maker section{overflow:visible}.maker section .world[data-id=fg-terrain-preview]{flex:0 0 200px}}
`;

export function arrangeMaker(main:HTMLElement,c:Controls,scroll:number){
  main.className="maker";
  const left=main.querySelector("section")??document.createElement("section"),right=document.createElement("article"),foot=document.createElement("footer");
  const group=(parent:HTMLElement,cls="")=>{
    const row=document.createElement("div");row.className=cls;parent.append(row);return row;
  };
  const move=(parent:HTMLElement,...ids:string[])=>{
    for(const id of ids){
      const child=main.querySelector<HTMLElement>('[data-id="'+id+'"]');
      if(child)parent.append(child.closest("form")??child);
    }
  };
  function adjust(parent:HTMLElement,id:string){
    const control=main.querySelector<HTMLInputElement>('input[data-id="'+id+'"]');
    if(!control)return;
    const box=group(parent,"adjust"),track=control.closest<HTMLElement>(".slider-steps")!;
    box.append(track.previousElementSibling!,track);
    move(box,id+"-reset");
  }
  const top=group(left);
  move(top,"fg-worlds-home","fg-choose-landscape");
  if(left.parentElement!==main){
    move(left,"fg-terrain-preview");
    turnModel(main,left.querySelector<HTMLElement>('[data-id=fg-terrain-preview]')!,c);
  }else left.prepend(top);
  move(group(left,"caption"),"fg-landscape-details","fg-reset-view","fg-preview-retry");
  if(left.querySelector("[data-id=fg-preview-retry]"))left.querySelector("[data-id=fg-landscape-details]")?.setAttribute("data-warn","");
  const narrow=matchMedia("(max-width:820px)").matches;
  const tools=narrow?right:left;
  const sizes=group(tools,"sizes");
  sizes.setAttribute("role","group");sizes.setAttribute("aria-label","Map size");
  move(sizes,"fg-world-size","fg-world-size-320","fg-world-size-640","fg-world-size-reset");
  for(const b of sizes.querySelectorAll("button")){
    const [title,testing]=b.textContent!.split(" · still being tested");
    if(testing===undefined)continue;
    const note=document.createElement("small");
    note.textContent="still being tested";b.replaceChildren(title,note);
  }
  const seeds=group(tools);
  move(seeds,"fg-another","fg-seed-back","fg-seed","fg-copy-seed","fg-seed-reset");
  move(tools,"fg-seed-issue");
  const terrain=group(right,"terrain");
  for(const id of ["relief","roughness","rainfall","sea-level"])adjust(terrain,"fg-"+id);
  const switches=group(right,"switches");
  move(switches,"fg-auto-rivers","fg-auto-rivers-reset","fg-auto-vegetation","fg-auto-vegetation-reset");
  for(const b of switches.querySelectorAll("button[aria-pressed]")){
    b.setAttribute("role","switch");b.setAttribute("aria-checked",b.getAttribute("aria-pressed")!);b.removeAttribute("aria-pressed");
  }
  move(right,"fg-new-curve");
  const shapes=group(right,"shapes");
  for(const b of main.querySelectorAll('[data-id^="fg-shape-"]'))shapes.append(b);
  move(right,"fg-new-elevation-graph");
  for(const name of ["point","output","input","scale","terraces"])adjust(right,"fg-new-elevation-"+name);
  move(group(right),"fg-new-elevation-add","fg-new-elevation-remove","fg-new-elevation-reset");
  if(narrow)move(tools,"fg-reset-all");
  move(foot,"fg-replace-note","fg-save-first","fg-new");
  if(!foot.querySelector("button")){
    const wait=document.createElement("button");
    wait.disabled=true;wait.textContent="Create world";foot.append(wait);
  }
  if(!narrow)move(foot,"fg-reset-all");
  // Keep save feedback and other notices visible.
  right.prepend(...[...main.childNodes].filter(node=>node!==left));
  if(left.parentElement!==main)main.append(left);
  main.append(right,foot);
  for(const b of main.querySelectorAll<HTMLButtonElement>(".adjust>button,.sizes [data-id=fg-world-size-reset],.switches button[data-id$='-reset']")){
    b.title=b.textContent!;b.setAttribute("aria-label",b.title);b.textContent="↺";
  }
  right.scrollTop=scroll;
}
