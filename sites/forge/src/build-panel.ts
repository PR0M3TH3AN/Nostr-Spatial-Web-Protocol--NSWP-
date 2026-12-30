import { buildEnabled,buildMode } from "./build-mode.js";
import { shapeGuide } from "./shape-guide.js";
import type { Forge } from "./forge.js";
import { roomParts, faceCuts, roundShapes, wallMaterials } from "./new-kinds.js";
import type { Focus } from "./workspace.js";
import { drawPlan, roomPlan } from "./room-plan.js";
import { sockets } from "./voxel/joints.js";

export const buildStyle = `
 main button:is([data-id^=fg-decal-card-],[data-id^=fg-room-card-],[data-id^=fg-shape-kind-],[data-id^=fg-shape-top-],[data-id^=fg-shape-over-]){display:inline-flex;flex-direction:column;gap:2px;width:31%;margin:2px 1%;padding:4px;font-size:12px;align-items:center;justify-content:center}
 main button:is([data-id^=fg-decal-card-],[data-id^=fg-room-card-],[data-id^=fg-shape-]) canvas{width:46px;height:46px;margin:0}
 :host([data-build]){left:max(156px,12vw);right:16px;top:auto;bottom:50px;width:auto;max-height:42dvh;border-radius:16px}
 :host([data-build][data-storey]){left:auto;right:12px;top:100px;bottom:54px;width:min(30vw,360px);max-height:none}
 :host([data-build]) header{padding:5px 12px}
 :host([data-build]) header button{min-height:32px}
 :host([data-build]) main{padding:0 12px 10px;scrollbar-gutter:stable}
 .build-tabs{display:flex;overflow-x:auto;gap:5px;padding:5px 0}
 .build-tabs button{flex:1 0 auto;white-space:nowrap;text-align:center;font-weight:600;min-height:32px;padding:5px}
 .build-guide{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:12px;max-width:760px;margin:auto}
 .build-guide>canvas{display:block;width:100%;height:auto;min-width:0;margin:0;object-fit:contain}
 .build-guide .build-grid button{overflow-wrap:anywhere;min-height:44px}
 @media(max-width:520px){.build-guide{grid-template-columns:1fr}.build-guide canvas{max-width:260px;margin:auto}}
 .build-guide p{grid-column:1/-1;text-align:center;margin:4px}
 :host([data-build]) button[data-id="fg-room-wall-delete"]{border:1px solid #ce8576;background:#452b28;color:#ffe8e0}
 .build-columns{display:grid;grid-template-columns:24% 40% minmax(0,1fr);gap:12px}
 .build-columns section{min-width:0}
 .build-columns section>button{width:100%;margin:3px 0;text-align:center}
 .build-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-bottom:6px}
 .build-grid button{padding:4px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:4px;font-size:12px;text-align:center;min-width:0}
 .build-grid canvas{width:100%;height:58px;object-fit:contain;margin:0;border-radius:6px}
 .build-grid button[aria-pressed=true]{background:#c9f5e6;color:#112a23}
 .build-pieces button{flex-direction:row;min-height:46px;padding:2px}
 .build-pieces canvas{width:44px;height:42px}
 @media(max-width:650px){
   .build-pieces button{flex-direction:column;gap:1px;min-height:50px}
   .build-pieces canvas{height:36px}
 }
 .build-three{grid-template-columns:repeat(3,minmax(0,1fr))}
 .build-two{grid-template-columns:repeat(2,minmax(0,1fr))}
 .build-plan{position:relative;margin:auto;width:100%;max-width:270px}
 .build-plan canvas{width:100%;height:auto;display:block;background:#141b20;cursor:pointer}
 .build-plan button{position:absolute;transform:translate(-50%,-50%);width:34px;height:34px;min-height:0;padding:0;opacity:0}
 .build-plan button:focus-visible,.build-plan button:hover{opacity:.45}
 .folds .fold{display:flex;align-items:center;width:100%;min-height:34px;margin:0;padding:0 4px;border-top:1px solid #3a3a3a;border-radius:0;background:transparent;font-size:13px;font-weight:560;color:#e6e6e6;text-align:left}
 .folds .fold:hover{background:#2e2e2e}
 .folds .fold::after{content:"";flex:none;width:6px;height:6px;margin:0 4px 0 auto;border:solid #a9a9a9;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg)}
 .folds .fold[aria-expanded=true]::after{transform:rotate(45deg) translate(-1px,-1px)}
 .fold-in{padding:2px 2px 10px}
 .fold-in button{font-size:12.5px;min-height:32px}
 .fold-in>button{display:block;width:100%;margin:3px 0}
 .fold-in h3{display:none}
 :host([data-side]) .build-columns{display:block}
 :host([data-side]) .build-columns section{margin-bottom:8px}
 :host([data-side]) .build-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
 /* What to draw: two and two at a desk. On a phone all four stand beside each other. */
 :host([data-side]) .build-draw{grid-template-columns:repeat(2,minmax(0,1fr))}
 :host([data-side]) .build-grid.build-two{grid-template-columns:repeat(2,minmax(0,1fr))}
 :host([data-side]) .build-grid canvas{height:46px}
 :host([data-side]) .build-pieces button{flex-direction:column;gap:2px;min-height:62px;overflow-wrap:break-word}
 :host([data-side]) .build-pieces canvas{width:100%;height:36px}
 :host([data-side]) .build-guide{grid-template-columns:1fr}
 :host([data-side]) button[data-id="fg-room-wall-delete"]{color:#ff9d8f}
 @media(max-width:940px){
   :host([data-build]){left:6px;right:6px;width:auto;bottom:8px;max-height:48dvh}
   :host([data-build][data-storey]){top:auto;bottom:8px;left:6px;right:6px;width:auto;max-height:36dvh}
   .build-columns{display:block}
   .build-columns section:first-child{display:grid;grid-template-columns:45% 1fr;gap:4px;align-items:center}
   .build-columns section:first-child .build-plan{grid-row:1/4}
   .build-columns section:first-child .build-grid{gap:2px}
   .build-plan button{width:24px;height:24px}
   .build-columns section:first-child .build-grid button{font-size:11px;padding:2px}
   .build-columns section:first-child .build-two{grid-template-columns:repeat(2,minmax(0,1fr))}
   .build-tabs button{min-width:max-content;overflow-wrap:normal}
   .build-grid button,.build-tabs button{min-height:44px;font-size:12px;padding:4px}
   :host([data-build]) main{padding:0 9px 12px}
   .build-plan{max-width:200px}
 }
`;

export function buildPanel(f: Forge, host: HTMLElement, outer: HTMLElement, heading: HTMLElement, render: () => void, atDesk: () => boolean = () => false) {
  const pages = ["Room", "Openings", "Materials", "Draw & pull", "Pieces"] as const;
  // At a desk the pages are dropdowns in the panel at the side, all closed at first. On a phone they are tabs over the lower edge.
  const words = { Room: "Shape and roof", Openings: "Doors and windows", Materials: "Wall finishes", "Draw & pull": "Draw and pull", Pieces: "Trim and pieces" } as const;
  let page: typeof pages[number] | undefined = "Room", active = false, side = false;
  let at = -1;
  let folds: HTMLButtonElement[] = [];
  let hit: typeof f.blockout.materialTarget, resetScroll = false;
  const b = f.blockout, main = outer;
  function begin(focus: Focus | undefined, same: boolean) {
    resetScroll = false;
    active = f.panel === "build" && (!focus || focus === "Surfaces") && b.tool === "select" && b.selectedBlock?.type === "room";
    side = active && atDesk();
    host.toggleAttribute("data-side", side);
    host.toggleAttribute("data-build", active && !side);
    host.toggleAttribute("data-storey",!!b.floorName && !side);
    if (!active) { hit = undefined; at = -1; return; }
    // Another room at a desk: its dropdowns start closed, unless a wall of it was pressed.
    if (side && at !== b.pick!.index) { same = false; at = b.pick!.index; }
    if (!same || hit !== b.materialTarget) {
      resetScroll = true;
      if(b.penFace.selected)page="Draw & pull";
      else if(!same || page!=="Openings")page = wallMaterials.open && (focus === "Surfaces" || b.materialTarget || b.wallTarget) ? "Materials" : side ? undefined : "Room";
      hit = b.materialTarget;
    }
    if(buildEnabled&&b.building){
      const s=buildMode(f);
      if(!s.request && s.part==="Face" && hit && (s.page==="Draw & pull"||s.page==="Openings"))page=s.page;
      if(s.request){page=s.request; s.request=undefined;resetScroll=true;}
      s.page=page==="Pieces"?undefined:page;
    }
    if (!side) { heading.textContent = "Build"; page ??= "Room"; }
    folds = [];
    const tabs = document.createElement("div");
    tabs.className = "build-tabs";
    for (const name of pages) {
      if(name==="Draw & pull" && (!faceCuts.open||b.selectedBlock?.sketch||b.selectedBlock?.loft))continue;
      if(name==="Pieces" && (!roomParts.open||b.selectedBlock?.sketch||b.selectedBlock?.loft))continue;
      if (name === "Materials" && !wallMaterials.open) continue;
      const button = document.createElement("button");
      button.textContent = side ? words[name] : name;
      if (side) {
        button.type = "button";
        button.className = "fold";
        button.dataset.page = name;
        button.setAttribute("aria-expanded", String(page === name));
        folds.push(button);
      } else button.setAttribute("aria-pressed", String(page === name));
      button.onclick = () => { if(buildEnabled&&b.building)buildMode(f).page=undefined; b.fitOpening=undefined; if(side&&page===name){b.penFace.cancel();page=undefined;render();f.refreshActions();return;} if(name==="Pieces")b.clearRoomFocus();else if(name!=="Draw & pull")b.penFace.cancel(); page = name; if(!side)main.scrollTop = 0; render(); f.refreshActions(); };
      tabs.append(button);
    }
    if (side) return;
    main.append(tabs);
    const activeTab=tabs.querySelector<HTMLElement>('[aria-pressed="true"]');
    if(activeTab)tabs.scrollLeft=activeTab.offsetLeft-tabs.offsetLeft+(activeTab.clientWidth-tabs.clientWidth)/2;
  }
  function show(id: string) {
    const tab = id.startsWith("fg-skin-draw-")?"Draw & pull":id.startsWith("fg-fitting-")?"Pieces":id.startsWith("fg-skin-") ? "Materials" : id.startsWith("fg-room-wall-") ? "Openings" : "Room";
    // A chosen shape takes its material on its own page.
    if(roundShapes.open&&page==="Draw & pull"&&b.penFace.selected&&/^fg-skin-(look|color|scale$|reset$)/.test(id))return true;
    return active ? page === tab : tab === "Room" || tab==="Openings" && !id.startsWith("fg-room-wall-plan-");
  }
  /** The dropdowns of a room at a desk, with what belongs to the open one inside it. `start`: the first node that is the page's. */
  function sides(start: number): HTMLElement {
    const box = document.createElement("div"), rest = [...main.childNodes].slice(start), title = heading.textContent;
    const holder = document.createElement("div");
    holder.append(...rest);
    if (page) { inner = holder; arrange(); }
    heading.textContent = title;
    box.className = "folds";
    for (const fold of folds) {
      box.append(fold);
      if (fold.dataset.page === page) { holder.className = "fold-in"; box.append(holder); }
    }
    return box;
  }
  let inner: HTMLElement | undefined;
  function arrange() {
    if (!active)return;
    const main = inner ?? outer;
    inner = undefined;
    if(page==="Room"){
      const list=main.querySelectorAll<HTMLButtonElement>('button[data-id^="fg-room-floor-"]');
      if(list.length){
        heading.textContent=b.floorName??"Room";
        const box=document.createElement("section");
        box.className="build-grid build-two";
        for(const prefix of ["view","above","below"]){
          const group=[...list].filter(button=>button.dataset.id!.startsWith("fg-room-floor-"+prefix));
          if(group.length>1&&prefix!=="view"){
            const title=document.createElement("strong");
            title.style.gridColumn="1/-1";
            title.textContent=prefix==="above"?"Stairs up along":"Stairs down along";
            box.append(title);
          }
          box.append(...group);
        }
        if (side) main.prepend(box); else main.querySelector(".build-tabs")?.after(box);
      }
      return;
    }
    const columns=document.createElement("div"), [left,middle,right]=Array.from({length:3},()=>document.createElement("section"));
    columns.className="build-columns";
    columns.append(left,middle,right);
    const buttons=[...main.querySelectorAll<HTMLButtonElement>("button[data-id]")];
    const named=(re:RegExp)=>buttons.filter(el=>re.test(el.dataset.id!));
    const selected=(list:HTMLButtonElement[])=>list.find(el=>el.getAttribute("aria-pressed")==="true");
    function grid(parent:HTMLElement,list:HTMLButtonElement[],cls="") {
      if(!list.length)return;
      const g=document.createElement("div");
      g.className="build-grid "+cls;
      g.append(...list);parent.append(g);
    }
    if(page==="Draw & pull"){
      heading.textContent=b.penFace.selected?"Shape · "+b.penFace.size:"Draw & pull";
      if(roundShapes.open)return shapePage();
      const guide=document.createElement("section"),picture=document.createElement("canvas"),tip=document.createElement("p");
      guide.className="build-guide";picture.width=600;picture.height=176;
      shapeGuide(picture.getContext("2d")!,0,0,600);
      tip.textContent=b.penFace.selected?"Drag the middle to move or an edge to resize.":"Draw on the face, release, then drag up to pull or down to cut.";
      guide.append(picture);
      grid(guide,named(/^fg-skin-draw-/),"build-two");
      guide.append(tip);main.append(guide);
      return;
    }
    /** One column: what to draw, what to do with it, and once one is chosen its top and its material. */
    function shapePage() {
      const guide=document.createElement("section"),tip=document.createElement("p"),chosen=!!b.penFace.selected;
      heading.textContent=chosen?"Shape · "+b.penFace.size.split(",")[0]:"Draw & pull";
      heading.style.textTransform=chosen?"none":"";
      tip.style.margin="6px 0";
      const rows=[...main.querySelectorAll<HTMLElement>(".slider-row")];
      const slider=(id:string)=>{const el=rows.find(r=>r.querySelector('[data-id="'+id+'"]'));if(el)guide.append(el);};
      grid(guide,named(/^fg-skin-draw-(Rectangle|Arch|Circle|Outline)$/),"build-draw");
      tip.textContent=b.penFace.meant?"That looks like an arch."
        :b.penFace.selected?"Drag a dot to change the shape, or its middle to move it."
        :b.penFace.drawn?"Choose how deep it goes, or drag on the face."
        :b.penFace.mode==="Arch"?"One drag across the wall, from the floor to the top."
        :b.penFace.mode==="Outline"?"Press corner by corner, or draw the line in one go."
        :"Choose a shape, then drag on a wall, the floor or the ceiling.";
      guide.append(tip);
      grid(guide,named(/^fg-skin-draw-(real|close)$/),"build-two");
      grid(guide,named(/^fg-skin-draw-way-/),"build-three");
      grid(guide,named(/^fg-skin-draw-top-/),"build-three");
      slider("fg-skin-draw-curve");
      grid(guide,named(/^fg-skin-draw-(pull|delete)$/),"build-two");
      if(chosen){
        grid(guide,named(/^fg-skin-draw-part-/),"build-two");
        grid(guide,named(/^fg-skin-look-/));
        grid(guide,named(/^fg-skin-color-/));
        slider("fg-skin-scale");
        guide.append(...named(/^fg-skin-reset$/));
      }
      main.append(guide);
    }
    if(page==="Pieces"){
      heading.textContent="Room pieces";
      function section(text:string,match:RegExp){
        const list=named(match);
        if(!list.length)return;
        const tip=document.createElement("p");
        tip.textContent=text;tip.style.margin="6px 0";main.append(tip);
        grid(main,list,"build-pieces");
      }
      section("Fit to room · Press again to remove",/^fg-fitting-(skirting|cornice|frames|door)$/);
      section("Choose a piece, then press a wall",/^fg-fitting-place-/);
      section("Placed in this room · Choose to edit",/^fg-fitting-existing-/);
      grid(main,named(/^fg-fitting-edit-/));
      return;
    }
    const walls=named(/^fg-(skin-face|room-wall-plan)-\d/), flats=named(/^fg-skin-face-[fc]/), sides=named(/^fg-skin-side-/);
    heading.textContent=[selected([...walls,...flats]),selected(sides)].filter(Boolean).map(el=>el!.textContent).join(" · ")||"Build";
    const diagram=document.createElement("div"), canvas=document.createElement("canvas");
    diagram.className="build-plan";
    canvas.width=520;canvas.height=288;
    const g=canvas.getContext("2d")!;
    g.scale(2,2);
    const plan=roomPlan(b.selectedBlock!,260,144,sockets(b.state.blocks,b.state.joints)[b.pick!.index]);
    const edges=walls.map(el=>plan[Number(el.dataset.id!.split("-").pop())]);
    drawPlan(g,plan,edges[walls.indexOf(selected(walls)!)]?.on);
    diagram.append(canvas);
    walls.forEach((el,i)=>{
      el.style.left=edges[i].mid.x*100/260+"%";el.style.top=edges[i].mid.y*100/144+"%";
      el.title=el.textContent!;diagram.append(el);
    });
    canvas.onclick=e=>{
      const x=e.offsetX*260/canvas.clientWidth,y=e.offsetY*144/canvas.clientHeight;
      let best=22;
      let pick:HTMLButtonElement|undefined;
      edges.forEach(({p,q,at},i)=>{
        const dx=q.x-p.x,dy=q.y-p.y;
        const a=at(Math.max(0,Math.min(1,((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy))));
        const d=Math.hypot(x-a.x,y-a.y);
        if(d<best){best=d;pick=walls[i];}
      });
      pick?.click();
    };
    left.append(diagram);

    grid(left,flats,"build-two");grid(left,sides,"build-three");
    middle.append(...named(/^fg-skin-own$/));
    grid(middle,named(/^fg-skin-look-/));
    const stay=named(/^fg-skin-stay-/);
    if(stay.length){
      const title=document.createElement("strong");title.textContent="Pattern";title.style.margin="6px 0 2px";middle.append(title);
      grid(middle,stay,"build-two");
    }
    grid(middle,named(/^fg-room-wall-(window|passage|pair)$/),"build-three");
    grid(middle,named(/^fg-room-wall-existing-/),"build-three");
    grid(middle,named(/^fg-room-wall-top-/),"build-two");
    const curve=main.querySelector('[data-id="fg-room-wall-curve"]')?.closest(".slider-row");
    if(curve)middle.append(curve);
    for(const key of ["width","height"]){
      const field=main.querySelector('[data-id="fg-room-wall-door-'+key+'"]')?.closest(".slider-row");
      if(field)middle.append(field);
    }
    const tops=named(/^fg-room-wall-door-top-/);
    if(tops.length){
      const title=document.createElement("strong");title.textContent="Entrance top";title.style.margin="6px 0 2px";middle.append(title);
      grid(middle,tops,"build-three");
    }
    middle.append(...named(/^fg-room-wall-door-reset$/));
    grid(middle,named(/^fg-skin-color-/));
    middle.append(...named(/^fg-skin-more$/));
    grid(middle,named(/^fg-skin-pattern-/));
    grid(middle,named(/^fg-skin-use-/));
    for(const el of [...main.children])if(!el.matches("nav,.build-tabs"))right.append(el);
    main.append(columns);
  }
  return { begin, show, arrange, sides, get side() { return side; }, get page() { return page; }, get active() { return active; },get hint(){
    if(b.floorName)return b.floorName+" · Room → Show all floors";
    if(host.hidden||!active)return;
    if(page==="Pieces")return "Press a picture to fit the room or place one piece";
    if(page==="Draw & pull")return "Draw a new shape or press one to edit it";
    if(page==="Materials")return "Pick a wall here or on the plan · Choose a finish · Line up at a corner";
    if(page==="Openings")return "Choose a window or passage · Point at the wall to fit it";
  },get compactPage() { return active && page !== "Room"; }, get resetScroll() { return resetScroll; } };
}
