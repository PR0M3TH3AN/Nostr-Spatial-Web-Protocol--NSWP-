import {moreOrder} from "./worlds-library.js";

export const libraryStyle=`
.library [data-id=fg-tour]{background:#203439;color:#9defde;border-color:#486469}
.library [data-id=fg-tour]:hover{background:#304d4c}
main.tour{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:10px;align-content:start}
main.tour nav{position:sticky;top:-10px;grid-column:1/-1;background:#202020;padding:8px 0;border-bottom:1px solid #415254}
main.tour nav button{min-height:40px;font-size:14px}
main.tour nav button[aria-pressed=true]{background:#aceedd;color:#152024}
main.tour>button{scroll-margin-top:76px}
@media(max-width:940px),(max-height:540px){main.tour nav{position:static}}
main.tour p{grid-column:1/-1;margin:4px 0}
main.tour p[data-id^=fg-group-]{margin-top:8px;font-size:17px;font-weight:600;color:#eee}
main.tour>button[data-id^=fg-visit-]{display:block;min-height:76px;margin:0;background:#263336;border:1px solid #415254;color:#96eedb;font-size:16px}
main.tour>button[data-id^=fg-visit-]:hover{border-color:#6ae5cc;background:#304d4c}
main.tour>button small{color:#c2cbcd;opacity:1;font-size:13px}
main.tour>button[data-id=fg-tour-back]{grid-column:1/-1;justify-self:start;margin:0}
main.library{display:grid;grid-template-columns:minmax(0,1fr) minmax(245px,27%);grid-template-rows:auto auto 1fr;gap:14px 22px;align-content:start}
.library>div{min-width:0}
.library .notices,.library .extras{grid-column:1/-1}
.library .shelf{grid-row:2;grid-column:1;align-self:start}
.library .current{grid-column:2;border-left:1px solid #464646;padding-left:18px;grid-row:2/span 2}
.library .current button:not(form button){display:block;width:100%;margin:5px 0}
.library .current button:is([data-id=fg-bin],[data-id=fg-missing],[data-id=fg-draft]){background:transparent;color:#c3d8d5;border-bottom:1px solid #424a49;border-radius:0}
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
.library .extras{grid-row:4;display:flex;flex-wrap:wrap;align-items:center;gap:6px;border-top:1px solid #444;padding-block:12px}
.library .extras p,.library .extras details{flex-basis:100%}
.library .extras summary{padding:14px 0;cursor:pointer;color:#ddd;font-size:16px}
.library details button{margin:4px}
.library details form{max-width:640px}
.library details>label{max-width:640px;margin:12px 0}
.library details input[type=file]{display:block;width:100%;margin-top:6px}
.library .extras details>p{margin-top:16px}
main.details{display:grid;grid-auto-rows:max-content;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-content:start;gap:14px 32px}
.details .top{grid-column:1/-1}
.details .top button{background:none;color:#c7dfd9}
main.details>button.world[data-id=fg-details]{display:flex;width:100%;max-width:none;align-self:start;margin:0;padding:0;gap:0;border:1px solid #414545;overflow:hidden}
main.details>button.world[data-id=fg-details] canvas{width:100%;height:auto;max-height:65dvh;object-fit:contain;background:#222d33}
.details .world span{font-size:21px;align-self:start;padding:14px 18px}
.details article{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.details article form{margin:0 0 12px;padding:0}
.details article label{font-size:15px;margin:0 0 7px}
.details article input{font-size:17px;width:calc(100% - 55px)}
.details article button{margin:0 5px 5px 0}
.details article [data-id=fg-open]{display:block;width:100%;margin:0 0 14px;font-size:16px;text-align:center}
.details .danger{width:100%;padding-top:18px;margin-top:10px;border-top:1px solid #464646}
main:not(.library,.gallery,.maker,.details)>button{display:inline-block;width:auto;margin:4px}
main:not(.library,.gallery,.maker,.details)>button.world{display:inline-flex;max-width:330px;vertical-align:top;width:100%}
main:not(.library,.gallery,.maker,.details)>form{max-width:570px}
main [data-id=fg-delete]{color:#ffa596;background:none}
main button:disabled{opacity:.48;cursor:default}
@media(max-width:820px){
 main.details{grid-template-columns:minmax(0,1fr)}
 main.details>button.world[data-id=fg-details] canvas{max-height:32dvh}
 main.library{display:flex;flex-direction:column;gap:12px}
 main.library>div{flex:none}
 .library .current{border-left:none;padding:0;border-top:1px solid #444;padding-top:10px}
 .library .shelf>.tiles{gap:8px}
 .library .shelf .start{padding:12px;font-size:17px}
 .library .shelf .start small{font-size:13px}
 main.library button.world canvas{height:130px}
 main.library button.world span{font-size:14px}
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
  const more=document.createElement("details"),title=document.createElement("summary");
  title.textContent="More";more.open=expanded;more.append(title);
  shelf.append(top);
  const idOf=(el:HTMLElement)=>el.dataset.id??el.querySelector<HTMLElement>("[data-id]")?.dataset.id??"";
  const children=Array.from(main.children) as HTMLElement[];
  children.sort((a,b)=>moreOrder(idOf(a))-moreOrder(idOf(b)));
  for(const el of children){
    const id=idOf(el);
    if(/^fg-(flat|sort|tour)$/.test(id))top.append(el);
    else if(id==="fg-count")shelf.append(el);
    else if(id.startsWith("fg-tile-"))tiles.append(el);
    else if(/^fg-(prev|next)$/.test(id))shelf.append(el);
    else if(moreOrder(id))more.append(el);
    else if(id.startsWith("fg-browse-"))explore.append(el);
    else if(!id || /^fg-(since|undone|undelete|taken|waits|lost|link|silent|alone|agent|down|retry|saving)/.test(id))notices.append(el);
    else current.append(el);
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
  if(more.children.length>1)extras.append(more);
  main.append(notices,shelf,current,explore,extras);
  if(current.children.length===1)current.remove();
  // A confirmation, Undo or a save can take precedence over other actions.
  for(const b of Array.from(main.querySelectorAll<HTMLElement>('[data-tone=primary]')).slice(1))b.dataset.tone="normal";
}

// Reuse the actual controls, including their save and confirmation handlers.
export function arrangeDetails(main:HTMLElement){
  const take=(id:string)=>main.querySelector<HTMLElement>('[data-id="'+id+'"]');
  const picture=take("fg-details"),rename=take("fg-rename")?.closest("form");
  if(!picture || !rename)return;
  const top=document.createElement("div"),article=document.createElement("article");
  top.className="top";
  for(const item of [take("fg-back"),main.querySelector("[data-note]")])if(item)top.append(item);
  const meta=take("fg-meta"),open=take("fg-open"),remove=take("fg-delete");
  if(meta)article.append(meta);
  article.append(rename);
  if(open)article.append(open);
  const actions=document.createElement("div");
  for(const child of [...main.children])if(child!==picture && child!==remove)actions.append(child);
  article.append(actions);
  if(remove){
    const danger=document.createElement("div");danger.className="danger";
    danger.append(remove);article.append(danger);
  }
  main.className="details";
  main.replaceChildren(top,picture,article);
}
