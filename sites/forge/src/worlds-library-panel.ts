import {exampleRow} from "./worlds-library.js";

export const libraryStyle=`
main.library{display:grid;grid-template-columns:minmax(0,1fr) minmax(245px,27%);grid-template-rows:auto auto 1fr;gap:14px 22px;align-content:start}
.library>div{min-width:0}
.library .notices,.library .extras{grid-column:1/-1}
.library .shelf{grid-row:2;grid-column:1;align-self:start}
.library .current{grid-column:2;border-left:1px solid #464646;padding-left:18px;grid-row:2/span 2}
.library .current button:not(form button){display:block;width:100%;margin:5px 0}
.library .current button:is([data-id=fg-refresh],[data-id=fg-bin],[data-id=fg-missing],[data-id=fg-draft]){background:transparent;color:#c3d8d5;border-bottom:1px solid #424a49;border-radius:0}
.library .notices button{margin:0 6px 6px 0}
.library .notices:empty{display:none}
.library h2{font-size:18px;margin:5px 0 12px;font-weight:600}
.library .shelf>div{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
.library .shelf h2{margin:0 auto 0 0}
.library [data-id=fg-flat]{border:1px solid #8eaaa4;color:#abefde;background:#243531;font-size:16px}
.library [data-id=fg-flat]::before{content:"+ ";font-weight:700}
.library .shelf>.tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch}
main.library button.world canvas{height:clamp(135px,21dvh,290px);object-fit:contain}
main.library button.world.open{border-color:#6ae5cc;box-shadow:inset 0 0 0 1px #6ae5cc}
.library .world em{color:#95ead9}
.library .shelf>.tiles:empty{display:none}
.library .shelf .start{width:100%;display:grid;grid-template-columns:1fr minmax(0,1.4fr);align-items:center;padding:14px 22px;gap:10px;background:radial-gradient(ellipse at 76% 46%,#344854,#182428 75%);border-color:#486469;font-size:21px}
.library .shelf .start:hover{border-color:#6ae5cc}
.library .shelf .start::before{display:none}
.library .shelf .start small{font-size:14px;line-height:1.55;color:#cbd9d8;opacity:1}
.library .start canvas{width:100%;max-height:32dvh;object-fit:contain}
.library .explore{grid-row:3;grid-column:1;align-self:start}
.library .explore button{margin:0 6px 4px 0;border-bottom:1px solid #53635f;border-radius:0;color:#bce8df;background:none}
.library .explore button::after{content:" ›"}
.library .extras{display:flex;flex-wrap:wrap;align-items:center;gap:6px;border-top:1px solid #444;padding-block:12px}
.library .extras p,.library .extras details{flex-basis:100%}
.library .extras summary{padding:14px 0;cursor:pointer;color:#ccc}
.library details button{margin:4px}
main:not(.library,.gallery,.maker)>button{display:inline-block;width:auto;margin:4px}
main:not(.library,.gallery,.maker)>button.world{display:inline-flex;max-width:330px;vertical-align:top;width:100%}
main:not(.library,.gallery,.maker)>form{max-width:570px}
main:not(.library,.gallery,.maker):has([data-id=fg-details]) .world{float:left;width:36%;margin-right:24px}
main [data-id=fg-delete]{color:#ffa596;background:none}
main button:disabled{opacity:.48;cursor:default}
@media(max-width:820px){
 main.library{display:flex;flex-direction:column;gap:12px}
 main.library>div{flex:none}
 .library .current{border-left:none;padding:0;border-top:1px solid #444;padding-top:10px}
 .library .shelf>.tiles{gap:8px}
 .library .shelf .start{padding:12px;font-size:17px}
 .library .shelf .start small{font-size:13px}
 main.library button.world canvas{height:130px}
 main.library button.world span{font-size:14px}
 main:not(.library,.gallery,.maker):has([data-id=fg-details]) .world{float:none;width:100%;margin:0 auto 12px}
}
`;

export function arrangeLibrary(main:HTMLElement,expanded:boolean,landscape?:()=>CanvasImageSource|null){
  main.className="library";
  const group=(cls:string,heading?:string)=>{
    const el=document.createElement("div");el.className=cls;
    if(heading){const h=document.createElement("h2");h.textContent=heading;el.append(h);}
    return el;
  };
  const notices=group("notices"),shelf=group("shelf"),top=group("title","Your worlds"),tiles=group("tiles");
  const current=group("current","Open world"),explore=group("explore","Explore"),extras=group("extras");
  const tests=document.createElement("details"),title=document.createElement("summary");
  title.textContent="Demo maps and performance tests";tests.open=expanded;tests.append(title);
  shelf.append(top);
  for(const el of Array.from(main.children) as HTMLElement[]){
    const id=el.dataset.id??el.querySelector<HTMLElement>("[data-id]")?.dataset.id??"";
    if(/^fg-(flat|sort)$/.test(id))top.append(el);
    else if(id==="fg-count")shelf.append(el);
    else if(id.startsWith("fg-tile-"))tiles.append(el);
    else if(/^fg-(prev|next)$/.test(id))shelf.append(el);
    else if(/^fg-(save|as|login|secure|guest|stayed|behind|refresh|draft|built|room|missing|bin|further|earlier|stop|backup|files|download)(-|$)/.test(id))current.append(el);
    else if(id.startsWith("fg-browse-"))explore.append(el);
    else if(exampleRow(id))tests.append(el);
    else if(!id || /^fg-(since|undone|undelete|taken|waits|lost|link|silent|alone|agent|down|retry)/.test(id))notices.append(el);
    else extras.append(el);
  }
  if(!tiles.childElementCount){
    const button=top.querySelector<HTMLButtonElement>("[data-id=fg-flat]"),canvas=landscape?.();
    if(button && canvas instanceof HTMLCanvasElement){
      const label=document.createElement("span"),detail=document.createElement("small");
      button.className="start";
      button.setAttribute("aria-label",button.textContent!);
      label.textContent="+ "+button.textContent;
      detail.textContent="Pick a landscape and shape the land.";
      label.append(detail);button.replaceChildren(label,canvas);
      shelf.append(button);
    }
  }
  const pager=shelf.querySelector("button[data-id=fg-prev],button[data-id=fg-next]");
  shelf.insertBefore(tiles,pager);
  if(tests.children.length>1)extras.append(tests);
  main.append(notices,shelf,current,explore,extras);
  if(current.children.length===1)current.remove();
  // A confirmation, Undo or a save can take precedence over other actions.
  for(const b of Array.from(main.querySelectorAll<HTMLElement>('[data-tone=primary]')).slice(1))b.dataset.tone="normal";
}
