import {createVoice, type Voice} from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

// Same registered actions as the wrist. Account, files and travel stay in the kit.
export function inspector(kit: WorldKit, f: Forge, workspace: HTMLElement) {
  const c = kit.controls;
  const host = document.createElement("aside");
  host.setAttribute("aria-label", "Forge inspector");
  host.hidden = true;
  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
 :host{position:fixed;top:max(16px,env(safe-area-inset-top));right:max(78px,env(safe-area-inset-right));bottom:max(24px,env(safe-area-inset-bottom));z-index:11;display:flex;flex-direction:column;width:min(344px,calc(100vw - 100px));max-height:fit-content;background:#172c2bf7;border-radius:22px;border:1px solid #587970;box-shadow:0 10px 34px #08151155;color:#fcf7e9;font:500 14px/1.4 system-ui;overflow:hidden}
 :host([hidden]){display:none}
 header{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid #40605a}
 b{color:#ffcc88;font:700 12px ui-monospace,monospace;letter-spacing:.18em}
 strong{font-weight:560;flex:1;text-transform:capitalize}
 main{padding:10px;overflow-y:auto;overscroll-behavior:contain;scrollbar-color:#5e8076 transparent;scrollbar-width:thin}
 button,input{font:inherit;color:inherit;background:#2b4542;border:1px solid transparent;padding:9px 12px;border-radius:11px;text-align:left;cursor:pointer;overflow-wrap:anywhere}
 button{min-height:40px}button:hover{background:#3c5f59}
 button:focus-visible,input:focus-visible{outline:2px solid #8affdc}
 nav{display:flex;flex-wrap:wrap;gap:5px;padding-bottom:10px}
 nav button{font-size:12px;min-height:32px;padding:6px 10px}
 main>button,form{display:block;width:100%;margin:4px 0}
 p,label{display:block;margin:5px 6px 10px;color:#c1ddd2;font-size:13px;overflow-wrap:anywhere}
 label{margin-bottom:4px}
 form{padding-top:7px}
 input{width:calc(100% - 46px);background:#102320;box-sizing:border-box;cursor:text}
 form button{margin-left:4px}
 [aria-pressed=true]{background:#aee3cf;color:#14302e}
 [data-tone=primary]{background:#f3c381;color:#1e2922}
 [data-tone=warn]{color:#ffb19f}
 canvas{height:36px;width:36px;vertical-align:middle;margin-right:12px;border-radius:8px}
 @media(max-width:780px) and (min-height:501px){:host([data-layout]){top:179px}}
 @media(max-height:500px){:host([data-layout]){right:8px;top:6px;left:auto;bottom:8px;width:min(42vw,344px)}}
 @media(max-width:620px){:host{left:8px;right:auto;top:8px;bottom:clamp(12px,22vh,172px);width:calc(100vw - 86px)}button{min-height:44px}input{font-size:16px}}
 `;
  const header = document.createElement("header"),
    brand = document.createElement("b"),
    heading = document.createElement("strong"),
    close = document.createElement("button"),
    main = document.createElement("main");
  brand.textContent = "FORGE";
  close.textContent = "Done";
  close.setAttribute("aria-label", "Close");
  header.append(brand, heading, close);
  root.append(style, header, main);
  document.body.append(host);
  // Immersive fields already use the kit's virtual keyboard and its microphone.
  // On flat screens recognition only fills the editable field. Save is a separate press.
  let voice: Voice | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let spokenFor: string | undefined;
  let notice="";
  function stopVoice(){
    clearTimeout(timer);
    spokenFor=undefined;
    notice="";
    voice?.cancel();
  }
  function dictate(){
    const target=main.querySelector<HTMLInputElement>("#fg-comment-save");
    if (!target || !voice || !f.pen.current()) return;
    const note=f.pen.book?.draft;
    if(!note)return;
    const focus=note.id;
    spokenFor=focus;
    const valid=()=>spokenFor===focus && !document.hidden && !host.hidden && f.pen.current() && f.pen.book?.draft===note;
    const setNotice=(message:string)=>{
      if(!valid()) return;
      notice=message;
      if(voice?.state==="idle") clearTimeout(timer);
      c.add();
    };
    try {
      voice.toggle({
        onText(text){
          const field=main.querySelector<HTMLInputElement>("#fg-comment-save");
          if(!valid() || !field)return;
          const next=(field.value+" "+text).trim();
          if(next.length>500){ c.say("Dictation too long. Shorten the note and try again."); return; }
          field.value=next;
        },
        say:setNotice,
      });
      clearTimeout(timer);
      if(voice.state==="listening")timer=setTimeout(()=>{if(valid())dictate();else stopVoice();},15000);
      else if(voice.state==="working")timer=setTimeout(()=>{stopVoice();c.add();},5000);
    }catch{stopVoice();c.say("Microphone unavailable. Type instead.");}
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden){stopVoice();f.pen.reviews.cancelSend();}});
  window.addEventListener("pagehide",stopVoice);
  function dismiss() {
    stopVoice();
    host.hidden = true;
    f.pen.reviews.cancelSend();
    workspace.hidden = !!kit.editorCovered?.() || !!document.pointerLockElement;
  }
  close.onclick = dismiss;
  const text = (s: string) => {
    const p = document.createElement("p");
    p.textContent = s;
    main.append(p);
  };
  let dirty = true,
    previous = "";
  const panelKey=()=>f.panel+":"+f.blockout.tool+(f.panel==="comments"?":"+f.pen.reviews.page+":"+f.pen.book?.draft?.id:"");
  function render() {
    const section = c.view().sections.find((s) => s.id === "forge");
    if (!section) return;
    const panel = panelKey();
    if(spokenFor && (!f.pen.current() || f.pen.book?.draft?.id!==spokenFor || f.pen.selected))stopVoice();
    const scroll = panel === previous ? main.scrollTop : 0;
    const samePanel = previous === panel;
    previous = panel;
    const key = (root.activeElement as HTMLElement | null)?.dataset.id;
    const old = new Map([...main.querySelectorAll("input")].map((i) => [i.dataset.id!, i.value]));
    host.toggleAttribute("data-layout", f.panel==="hud" && !!f.blockout.state.game?.pieces.length);
    heading.textContent =
      f.panel === "comments" && f.pen.reviews.open ? "Private reviews" :
      f.panel === "hud" ? "Game HUD" : f.panel === "visit" ? "Visit" : f.panel === "entities" && f.blockout.tool === "zone" ? "Volumes & doors" : f.panel;
    const tabs = document.createElement("nav");
    tabs.hidden=f.panel==="comments";
    if(tabs.hidden)tabs.style.display="none";
    main.replaceChildren(tabs);
    if (!(f.panel === "visit" && f.exploring)) text(section.note);
    for (const row of section.items) {
      if (f.panel==="comments" && !/^(fg-comment-|fg-release$|forge-view$)/.test(row.id)) continue;
      if(f.panel==="hud" && !/^(fg-tab-|fg-hud-|fg-explore$|forge-(undo|redo)$)/.test(row.id)) continue;
      if (f.panel === "visit" && f.exploring && !row.id.startsWith("visit-") && row.id !== "fg-explore") continue;
      if (row.kind === "line") {
        text(row.label);
        continue;
      }
      if (row.kind === "slider" && row.slider) {
        const label=document.createElement("label"), control=document.createElement("input");
        label.textContent=row.label;
        control.type="range";
        control.min="0";control.max=String(row.slider.max());control.value=String(row.slider.value());
        control.dataset.id=row.id;control.setAttribute("aria-label","Preview value");control.style.width="100%";
        control.style.accentColor="#aee3cf";control.style.cursor="ew-resize";
        control.oninput=()=>{ c.run(row.id,control.value); label.textContent="Sample · "+control.value+"%" };
        control.onchange=()=>{control.blur();update()};
        main.append(label,control);
        continue;
      }
      if (row.kind === "field") {
        const form = document.createElement("form"),
          label = document.createElement("label"),
          input = document.createElement("input"),
          apply = document.createElement("button");
        input.id = label.htmlFor = row.id;
        label.textContent = row.label;
        input.dataset.id = row.id;
        input.value = (samePanel ? old.get(row.id) : "") ?? "";
        input.autocomplete = "off";
        if (row.id === "fg-comment-save") {
          input.placeholder = "What should change here?";
          input.maxLength = 500;
          input.required = true;
        }
        apply.textContent = "↵";
        apply.setAttribute("aria-label", "Apply " + row.label);
        apply.type = "submit";
        form.onsubmit = (e) => {
          e.preventDefault();
          if(row.id==="fg-comment-save"){
            stopVoice();
            input.blur();
            c.run(row.id,input.value);
          }else if (c.run(row.id, input.value)) input.value = "";
        };
        form.append(label, input, apply);
        main.append(form);
        if(row.id==="fg-comment-save"){
          if(!voice){
            voice=createVoice({storage:null});
            voice.subscribe(()=>{if(!host.hidden && f.panel==="comments")c.add();});
          }
          if(voice.source){
            const mic=document.createElement("button");
            mic.dataset.id="fg-comment-mic";
            mic.textContent=voice.state==="listening"?"Stop and review":voice.state==="working"?"Transcribing…":voice.state==="asking"?"Allow browser transcription":"Dictate";
            mic.disabled=voice.state==="working";
            mic.onclick=dictate;
            main.append(mic);
            if(notice)text(notice);
          }
        }
        continue;
      }
      const b = document.createElement("button");
      b.dataset.id = row.id;
      b.dataset.tone = row.tone;
      if (row.on !== null) b.setAttribute("aria-pressed", String(row.on));
      if (row.kind === "tile" && row.picture) {
        const pic = row.picture();
        if (pic) {
          const thumb = document.createElement("canvas");
          thumb.width = thumb.height = 64;
          thumb.getContext("2d")?.drawImage(pic, 0, 0, 64, 64);
          b.append(thumb);
        }
      }
      if(row.id==="fg-comment-ink"){
        const swatch=document.createElement("span");
        swatch.style.cssText="display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:9px;background:#"+f.pen.color.toString(16).padStart(6,"0");
        b.append(swatch);
      }
      b.append(row.label);
      b.onclick = () => {
        if (row.kind === "copy") {
          if (row.copy)
            void navigator.clipboard.writeText(row.copy).then(
              () => c.say("Copied"),
              () => c.say("Clipboard unavailable."),
            );
          return;
        }
        if (c.run(row.id) && ["fg-comment-login", "fg-explore", "fg-spawn-test", "forge-walk", "forge-view", "fg-release"].includes(row.id))
          dismiss();
      };
      (row.id.startsWith("fg-tab-") ? tabs : main).append(b);
    }
    main.scrollTop = scroll;
    if (key) root.querySelector<HTMLElement>('[data-id="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
    dirty = false;
  }
  function update() {
    if (
      !host.hidden &&
      dirty &&
      !(
        root.activeElement instanceof HTMLInputElement &&
        root.activeElement.value &&
        previous === panelKey()
      )
    )
      render();
  }
  c.subscribe(() => {
    if (!dirty && !host.hidden) queueMicrotask(update);
    dirty = true;
  });
  addEventListener(
    "keydown",
    (e) => {
      if (host.hidden || e.code !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      dismiss();
    },
    true,
  );
  return {
    open() {
      host.hidden = false;
      workspace.hidden = true;
      previous = "";
      render();
    },
    update(covered: boolean) {
      if (covered && !host.hidden) { stopVoice(); host.hidden = true; f.pen.reviews.cancelSend(); }
      update();
      f.inspectingComments = !host.hidden && f.panel==="comments" && f.pen.enabled;
      f.hudInspect = !host.hidden && f.panel === "hud";
      return !host.hidden;
    },
  };
}
