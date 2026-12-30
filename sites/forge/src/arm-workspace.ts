import { precision, precisionWords } from "./ux-precision.js";
import type { StudioSlider } from "./studio-controls.js";
import { libraryEnabled } from "./library-switch.js";
import { chrWrites } from "./character-level-data.js";
import {buildEnabled,buildMode} from "./build-mode.js";
import {armBar,armMenu,armRack,armRecent} from "./build-arm.js";
import {projection} from "./build-tools.js";
import { uxFixes } from "./ux-fixes.js";
import { storeEnabled } from "./store-switch.js";
import {shapeGuide} from "./shape-guide.js";
import { roomPlan,drawPlan } from "./room-plan.js";
import { sockets } from "./voxel/joints.js";
import { deleteWords } from "./delete-chosen.js";
import type { WorldButton, WorldSheet, UiItemView } from "nswp-sdk/ui";
import { bands, previewModes, lightViews, lightControls, lightKeys, lightLabel, type PreviewMode } from "./editor-preview.js";
import { toolPaths, toolStroke } from "./tool-icons.js";
import { EXACT_ROW, isExactRow } from "./slider-steps.js";
import { railGroups, releaseWord, toolLabels, topGroups, palettes, clockStops, skyGroup, skyGroups, riverChoice, riverSetting, riverGroup, pondSetting, pondGroup, type Focus } from "./workspace.js";
import { toolIcons, toolNames } from "./transform-toolbar.js";
import { transformTools } from "./transform-handles.js";
import { particlePages } from "./particle-tool.js";
import type { Forge } from "./forge.js";

export type ArmTool = keyof typeof toolPaths;
const paths = new Map<string, Path2D>();
const cube = "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v5";
const ink = "#f5f5f5",
  muted = "#c6c6c6",
  dark = "#171717";
const width = 1190,
  height = 760;
const pageNames: Record<string, string> = {
  heightmap: "Heightmap",
  water: "Water",
  surface: "Surfaces",
  skins: "Build · Materials",
  draw:"Draw & pull",
  sky: "Sky",
  materials: "Materials",
  "terrain-materials": "Terrain materials",
  paint: "Paint",
  plants: "Plant",
  ...Object.fromEntries(particlePages.map(p => [p.key, p.label])),
};
const tools: Record<string, string> = { effect:"Effects",spawn: "Entities", zone: "Volumes", sign: "Signs", add: "Raise" };
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Only the property list scrolls. All coordinates are in logical pixels, including
// the slider track and the button rectangles returned to the kit's ray picker.
export function armWorkspace(f: Forge, root: boolean, page?: string, direct?: ArmTool, previewOpen = false): WorldSheet {
  const b = f.blockout;
  const mode=buildEnabled?buildMode(f):undefined;
  const build=mode?.name==="Build";
  const tool = b.tool ?? f.mode;
  const focus = page ? pageNames[page] : direct;
  const title = f.cast?.active&&!root&&f.panel==="entities"?"Characters":root
    ? "Editor"
    : (focus ??
      (page
        ? upper(page)
        : f.panel === "hud"
          ? "HUD"
          : ["comments", "team", "studio", "kits"].includes(f.panel)
            ? upper(f.panel)
            : tool === "off"
              ? upper(f.panel)
              : (tools[tool] ?? upper(tool))));
  const pan = releaseWord(f);
  const active = title === "Editor" && !f.editing ? pan : title, deleting = b.penFace?.selected ? b.penFace.size + " · Delete shape" : deleteWords(f);
  return {
    width,
    height,
    key: JSON.stringify([
      title, mode?.name, mode?.revision, mode?.projection?b.pick?.index:undefined,
      root,
      page,
      f.panel,
      // The list of who can get a comment begins at its own first row.
      f.pen?.choosing,
      tool,
      f.view.active,
      f.view.landing,
      f.view.inclination,
      f.showScale,
      f.previewMode.mode, f.previewMode.lighting,f.previewMode.lightPitch,f.previewMode.lightFrozen, f.previewMode.lightReadout,
      previewOpen,
      b.free,
      b.tracing,
      b.alignment.mode,
      deleting,
      page==="plants"?b.plantPictureRevision:0,
      f.cast?.pictures,
    ]),
    draw(g, section, hot, offset, track) {
      if(mode)mode.hot=hot==="act:arm-b-mode";
      const fixed: WorldButton[] = [],
        rows: WorldButton[] = [];
      const items = new Map(section.items.map((i) => [i.id, i]));
      const font = (size: number, weight = 500) => {
        g.font = weight + " " + size + "px system-ui,sans-serif";
      };
      function rect(x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient, edge?: string) {
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fillStyle = color;
        g.fill();
        if (edge) {
          g.strokeStyle = edge;
          g.lineWidth = 1;
          g.stroke();
        }
      }
      const panels: {x:number;y:number;w:number;h:number}[] = [];
      function panel(x: number, y: number, w: number, h: number) {
        panels.push({x,y,w,h});
        rect(x, y, w, h, 12, "rgba(30,30,30,.975)", "#5a5a5a");
      }
      function text(s: string, x: number, y: number, size = 15, color = ink, weight = 500, max = width, center = false) {
        font(size, weight);
        g.fillStyle = color;
        g.textBaseline = "middle";
        g.textAlign = center ? "center" : "left";
        g.fillText(s, x, y, max);
      }
      function header(label: string, x: number, y: number) {
        g.letterSpacing = "1.8px";
        text(label.toUpperCase(), x, y, 12, muted, 700);
        g.letterSpacing = "0px";
      }
      function icon(path: string, x: number, y: number, size: number, color: string) {
        let p = paths.get(path);
        if (!p) {
          p = new Path2D(path);
          paths.set(path, p);
        }
        g.save();
        g.translate(x - size / 2, y - size / 2);
        g.scale(size / 24, size / 24);
        g.lineJoin = "round";
        g.lineCap = "round";
        g.lineWidth = toolStroke;
        g.strokeStyle = color;
        g.stroke(p);
        g.restore();
      }
      function button(
        id: string,
        label: string,
        x: number,
        y: number,
        w: number,
        h: number,
        on = false,
        symbol?: ArmTool,
        vertical = false,
        fill = false,
      ) {
        const enabled = !id.startsWith("act:") || items.has(id.slice(4));
        if (enabled) fixed.push({ id, label, x, y, w, h });
        const hover = hot === id && enabled;
        if (on || hover || fill)
          rect(x, y, w, h, 7, on ? "#f0f0f0" : hover ? "#474747" : "#343434", hover ? (on ? "#999" : "#fff") : undefined);
        const color = !enabled ? "#808080" : symbol === "Delete" ? "#ff9d8f" : on ? dark : ink;
        if (vertical && symbol) {
          icon(toolPaths[symbol], x + w / 2, y + 13, 20, color);
          text(label, x + w / 2, y + h - 10, 13.5, color, on ? 700 : 510, w - 4, true);
        } else if (symbol) {
          const only = symbol === "Undo" || symbol === "Redo" || symbol === "Delete" || symbol === "Worlds" || symbol === "Team";
          font(15, on ? 670 : 510);
          const tw = only ? 0 : Math.min(w - 40, g.measureText(label).width);
          // Reserve the full icon box, gap and both side insets before centering.
          const start = only ? x + w / 2 : x + (w - tw - 24) / 2 + 9;
          icon(toolPaths[symbol], start, y + h / 2, only ? 19 : 18, color);
          if (!only) text(label, start + 15, y + h / 2, 15, color, on ? 670 : 510, tw);
        } else text(label, x + w / 2, y + h / 2, 14.5, color, 600, w - 8, true);
      }
      const id = (key: ArmTool) =>
        key === "Settings" ? "tab:world-settings" : key === "Worlds" ? "tab:my-worlds" : "act:arm-" + key.toLowerCase();
      panel(2, 2, width - 4, 54);
      icon(cube, 26, 29, 24, ink);
      let left = 46;
      const lengths: Partial<Record<ArmTool, number>> = {
        World: 76,
        Studio: 76,
        Worlds: 39,
        Undo: 39,
        Redo: 39,
        Delete: 39,
        View: 100,
        Tilt: 66,
        Walk: 68,
        Fit: 60,
        XYZ: 66,
        Comments: 116,
        Team: 39,
        HUD: 66,
        Preview: 94,
        Explore: 92,
      };
      for (const [name, keys] of topGroups) {
        if (name === "Workspace") left = width - 19 - keys.reduce((n, key) => n + (lengths[key] ? lengths[key]! + 2 : 0), 0);
        if (name !== "Project") {
          rect(left + 3, 10, 1, 38, 0, "#555");
          left += 9;
        }
        for (const key of keys) {
          if(mode&&key==="Studio")continue;
          if(mode&&key==="World"){
            button("act:arm-b-mode",mode.name+" ▾",left,9,126,40,true,mode.name==="Build"?"Room":mode.name);
            left+=128;continue;
          }
          if(typeof __forgePreview!=="undefined"&&__forgePreview&&(key==="Team"||key==="Comments"))continue;
          const w = lengths[key];
          if (!w || (name === "View" && key !== "View" && !f.view.active)) continue;
          // Undo and Redo keep their names, as at a desk. The line under the tools says which edit it is (below).
          const label = key === "View" ? (f.view.active ? "Ground" : "Overview") :
            key === "Preview" && f.previewMode.mode !== "game" ? (f.previewMode.mode === "wire" ? "LOD" : "Neutral") : key;
          const on =
            key === "XYZ"
              ? f.showScale
              : key === "World"
                ? f.panel !== "studio"
              : key === "Tilt"
                ? f.view.inclination > 0.5
                : key === "Walk"
                  ? f.view.landing
                  : key === "Explore" || (key === "Preview" ? previewOpen || f.previewMode.mode !== "game" : key === title);
          button(id(key), label, left, 9, w, 40, on, key);
          left += w + 2;
        }
      }
      const leftX = build?5:57;
      panel(leftX, 69, 214, 680);
      const pitch=chrWrites||libraryEnabled||storeEnabled?39:42;
      let y = 73;
      if(build)armRack(f,button);else for (const [group, keys] of railGroups) {
        if (y > 73) rect(leftX + 10, y, 194, 1, 0, "#484848");
        header(group, leftX + 17, y + 14);
        y += 23;
        let i = 0;
        for (const key of keys) {
          // The third of three stands alone in its row, two more share one.
          const label = key === "Clear" ? pan : toolLabels[key] ?? key, wide = key==="Heightmap" || (key==="Characters"||key==="Library"||key==="Store")&&keys.length===3 || !!toolLabels[key];
          button(
            id(key),
            label,
            leftX + 7 + (i % 2) * 101,
            y + Math.floor(i / 2) * pitch,
            wide ? 200 : 99,
            pitch-2,
            active === (key === "Clear" ? pan : key),
            key === "Clear" ? pan : key,
            true,
          );
          i += wide ? 2 : 1;
        }
        y += Math.ceil(i / 2) * pitch + 2;
      }
      // The open middle stays transparent. Controls live on small islands.
      const buildBar=build&&!previewOpen, offsetY=buildBar?57:0;
      if(buildBar){
        panel(235,69,596,51);armBar(f,button,241,75);
        if(mode.projection){
          panel(235,460,260,182);
          g.save();g.translate(240,465);projection(f,g,250,172);g.restore();
        }
      }
      let optionX = 297;
      const options: [string, string, ArmTool, boolean, number][] = [];
      if (!build&&items.has("fg-free")) options.push(["fg-free", b.free ? "Free" : "Snap", "Snap", !b.free, 100]);
      if (items.has("fg-align"))
        options.push([
          "fg-align",
          b.alignment.mode === "Off" ? "No hints" : b.alignment.mode,
          "Hints",
          b.alignment.mode === "Magnet",
          114,
        ]);
      if (items.has("fg-trace")) options.push(["fg-trace", build ? "Curve" : "Trace", "Trace", b.tracing, 97]);
      if (options.length) {
        panel(
          optionX,
          69+offsetY,
          options.reduce((n, o) => n + o[4] + 2, 10),
          51,
        );
        optionX += 6;
        for (const [key, label, symbol, on, w] of options) {
          button("act:" + key, label, optionX, 75+offsetY, w, 39, on, symbol);
          optionX += w + 2;
        }
      }
      // Move, scale and rotate stand together, as beside the axes at a desk. None pressed: every widget shows.
      const grips = previewOpen ? [] : transformTools.filter((t) => items.has("fg-grip-" + t));
      if (grips.length) {
        const top = offsetY+(options.length ? 128 : 69);
        panel(297, top, grips.length * 104 + 10, 51);
        grips.forEach((t, i) => button("act:fg-grip-" + t, toolNames[t], 303 + i * 104, top + 6, 102, 39, !!items.get("fg-grip-" + t)!.on, toolIcons[t]));
      }
      const history = uxFixes.open && (hot==="act:arm-undo" || hot==="act:arm-redo") ? items.get(hot.slice(4))?.label : undefined;
      if (history && !previewOpen) {
        const top=offsetY+(options.length?128:69)+(grips.length?59:0);
        panel(297,top,326,44);
        text(history,310,top+22,16,ink,600,300);
      } else if (deleting && !previewOpen) {
        const top = offsetY+(options.length ? 128 : 69) + (grips.length ? 59 : 0);
        font(16, 600);
        panel(297, top, Math.min(326, g.measureText(deleting).width + 58), 44);
        icon(toolPaths.Delete, 320, top + 22, 19, "#ff9d8f");
        text(deleting, 339, top + 22, 16, ink, 600, 270);
      }
      if (previewOpen) {
        const lights=items.has("arm-indirect-bounce");
        const controls=items.has("arm-probe-pitch");
        panel(297, 128, 326, 167+(lights?39*lightKeys.length:0)+(controls?39*lightControls.length:0));
        let row = 133;
        for (const mode of Object.keys(previewModes) as PreviewMode[]) {
          button("act:arm-preview-"+mode, previewModes[mode], 303, row, 314, 38, f.previewMode.mode === mode && (!f.previewMode.lighting||f.previewMode.lighting==="off"));
          row += 39;
        }
        button("act:arm-properties", "Properties", 303, row, 314, 38);
        if(lights)for(const key of lightKeys){
          row+=39;
          button("act:arm-indirect-"+key,lightViews[key],303,row,314,38,f.previewMode.lighting===key);
        }
        if(controls)for(const key of lightControls){
          row+=39;
          button("act:arm-probe-"+key,lightLabel(f.previewMode,key),303,row,314,38);
        }
      }
      const view=f.previewMode.lighting;
      if(view&&view!=="off"){
        panel(297,655,326,94);
        header(lightViews[view],313,677);
        text(f.previewMode.lightReadout,313,702,15,ink,500,296);
        text(view==="resolution"?"Mint near · Orange far":view==="validity"?"Mint open · Red blocked":"Game lighting to reset",313,727,14,muted);
      }
      if (f.previewMode.mode === "wire") {
        panel(297, 630, 326, 119);
        header("LOD · Terrain patch size", 313, 648);
        bands.forEach(([name,color],i)=>{
          const x = 314 + (i % 2) * 153, y = 677 + Math.floor(i / 2) * 27;
          rect(x,y-5,10,10,2,color);
          text(name,x+18,y,14,color);
        });
      }
      const planting=page==="plants";
      const library=planting&&["search","custom","mix-add","scope"].some(k=>items.has("fg-plant-"+k))&&!f.treePen?.enabled();
      const recents=build&&!library;
      const x = library?286:build?839:671,
        w = library?776:build?345:391,
        top = 69,
        guest = items.get("arm-guest"),
        start = top + 58 + (guest ? 52 : 0)+(recents?82:0),
        limit = height - start - 18;
      const groups = new Map<string, UiItemView[]>();
      const add = (group: string, i: UiItemView) => {
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group)!.push(i);
      };
      const ordinary = section.items.filter((i) => !i.id.startsWith("arm-"));
      const skip =
        /^(forge-(undo|redo|delete|view|walk|fit|reference|bigger|smaller)|fg-(explore|release|free|align|trace|quick-.+|wrist-home|grip-.+|build-delete|lighting-delete))$/;
      const basic =
        /^(fg-(build-(wall|room|floor|path|select)|lighting-(light|select)|smooth|erode|sign|zones|spawn)|forge-(add|dig))$/;
      for (const i of ordinary) {
        const k = i.id;
        if (skip.test(k) || isExactRow(k, i, id => items.get(id))) continue;
        if(build&&/^fg-(entrance|preset|snap)$/.test(k))continue;
        if(build&&k.startsWith("fg-new-card-")){add("New brush",i);continue;}
        // It stands in the line under the title.
        if (guest && (/^fg-(agent-stop|agent-stopped|stop-here)$/.test(k) || (k === "fg-agent-state" && i.label === guest.label + "."))) continue;
        if (/^fg-(newer|continue.*|blank)$/.test(k)) {
          if (!root) continue;
          add("Last time", i);
          continue;
        }
        // Where this world is kept: on the first page, and on every one while something has to be done.
        if (uxFixes.open && k.startsWith("fg-first-")) { add("Start creating",i); continue; }
        if (k.startsWith("fg-kept")) {
          if (root || items.get("fg-kept")?.tone === "warn") add("This world", i);
          continue;
        }
        if (root) {
          // Whoever builds here comes before the tools.
          if (k.startsWith("fg-agent-")) add(f.guest!.name, i);
          // Not Build: its tools stand in the strip beside this, and its page would hold nothing.
          if (!(mode&&k==="fg-tab-studio")&&/^fg-tab-(terrain|nature|lighting|entities|kits|studio)$/.test(k)) add("All editor settings", i);
          continue;
        }
        if (k.startsWith("fg-tab-")) continue;
        if(k.startsWith("fg-fitting-")){
          add(k.startsWith("fg-fitting-place-")?"Choose and point at a wall":i.picture?"Fit to room":"Placed pieces",i);
          continue;
        }
        if(k.startsWith("fg-room-floor-")){
          add(k.startsWith("fg-room-floor-above-")?"Stairs up along":k.startsWith("fg-room-floor-below-")?"Stairs down along":"Floors",i);
          continue;
        }
        if(k==="fg-wrist-room"||k==="fg-wrist-draw"||k==="fg-wrist-pieces"){add("Build",i);continue;}
        if (k === "fg-wrist-back") {
          if (page) add("", i);
          continue;
        }
        if(planting&&k.startsWith("fg-plant-")){
          add(library&&k==="fg-plant-select"?"Settings":"Plants",i);continue;
        }
        if (focus && focus in palettes && !palettes[focus as Focus].test(k)) continue;
        if (basic.test(k) && !page && !(uxFixes.open && k === "fg-spawn")) continue;
        if (!page && f.panel === "build" && /^(fg-wrist-(brush|guides))$/.test(k)) continue;
        if (!page && f.panel === "build" && /^(fg-(preset|snap|finish))$/.test(k) && b.tool === "select") continue;
        if (!page && f.panel === "terrain" && k === "fg-wrist-sculpt" && items.has("fg-sculpt-curve")) continue;
        if (k === "fg-wrist-back" || k === "fg-wrist-home") continue;
        // What the model is called and whether it is kept come first, then what one does with its parts.
        if (f.panel === "studio" && !page && /^fg-(studio-(title|name|save|sync)|wrist-(shape|finish))$/.test(k)) {
          add(k.startsWith("fg-wrist-") ? "" : "This model", i);
          continue;
        }
        const group = focus === "Sky" ? skyGroup(k) : riverSetting(k) ? riverGroup : pondSetting(k) ? pondGroup : /^fg-plant-(group-|garden|groves|wood-|fern-falls|ingredients|sow$|library-|pick|ground)/.test(k)?"Species":/^fg-road-/.test(k)?"Roads":/^fg-room-wall-/.test(k)?"Walls & openings":/^fg-skin-stay-/.test(k)?"Pattern":/^fg-skin-/.test(k)?"Surface":/^fg-(entrance|room-|join-|turn)/.test(k)
          ? "Architecture"
          : /^(fg-(preset|snap|finish|tune-(wall-height|width|path|core|noise|height|scale|resolution)|range-|size-(terrain|nature)|water-depth|sculpt-|path-|forms?$))/.test(
                k,
              )
            ? "Brush"
            : /^fg-(guides|wrist-|cutaway|surface)/.test(k)
              ? "Settings"
              : /^fg-day-(weather-|amount|fog|sound|signal)/.test(k)
                ? "Weather"
                : /^fg-wave-/.test(k)
                  ? "Waves & banks"
                  : /^fg-wind/.test(k)
                    ? "Wind"
                    : /^fg-plant-/.test(k)
                      ? "Plants"
                      : /^fg-mat-/.test(k)
                        ? "Material editor"
                        : /^fg-light-/.test(k)
                          ? "Light"
                          : /^fg-(day-|tune-|sky$)/.test(k)
                            ? "Environment"
                            : "";
        add(group, i);
      }
      const order = [
        "Floors","Stairs up along","Stairs down along",
        "Build","Surface","Pattern","Walls & openings",
        "This world",
        "This model",
        "Last time",
        ...skyGroups,
        riverGroup,
        pondGroup,
        "Species",
        "Architecture",
        "Brush",
        "Roads",
        "Light",
        "Environment",
        "Plants",
        "Material editor",
        "",
        "Settings",
        "Waves & banks",
        "Weather",
        "Wind",
        "All editor settings",
      ];
      const rank = [
        "fg-studio-title",
        "fg-studio-name",
        "fg-studio-save",
        "fg-studio-sync",
        "fg-wrist-finish",
        "fg-wrist-shape",
        "fg-studio-add",
        "fg-mat-back",
        "fg-preset",
        "fg-snap",
        "fg-range-sculpt",
        "fg-tune-wall-height",
        "fg-tune-width",
        "fg-tune-height",
        "fg-finish",
        "fg-guides",
      ];
      const score = (i: UiItemView) => {
        const n = rank.indexOf(i.id);
        return n < 0 ? rank.length : n;
      };
      const heads: { label: string; y: number }[] = [];
      const labels = new Map<WorldButton, string[]>();
      function wrap(label: string, available: number) {
        const lines: string[] = [];
        font(15);
        let line = "";
        for (const word of label.split(/\s+/)) {
          if (line && g.measureText(line + " " + word).width > available) {
            lines.push(line);
            line = "";
          }
          line += (line ? " " : "") + word;
        }
        lines.push(line);
        return lines;
      }
      let diagram: { y:number; plan:ReturnType<typeof roomPlan>; selected?:ReturnType<typeof roomPlan>[number]["on"] }|undefined;
      const edgeId=/^fg-(skin-face|room-wall-plan)-(\d+)$/;
      y = start+(page==="draw"?114:0);
      for (const [name, list] of [...groups].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))) {
        if (name) {
          heads.push({ label: name, y: y + 16 });
          y += 32;
        }
        const sorted = list.sort((a, b) => score(a) - score(b));
        for (let index = 0; index < sorted.length; index++) {
          const item = sorted[index];
          if(library){
            // Equal-sized hit boxes in a row. Keep each click in the SDK's
            // scrollable viewport so occlusion and ray tests still agree.
            const prefix=/^fg-plant-(nav-|family-|section-|result-|wood-|stored-|stage-|fern-falls)/.exec(item.id)?.[0];
            if(prefix){
              const plant=prefix.endsWith("result-"),mix=/wood-|stored-|fern-falls/.test(prefix);
              const columns=plant?5:mix||prefix.endsWith("nav-")?3:4;
              const cell=(w-24)/columns, h=plant||mix?160:43;
              let col=0;
              while(col<columns&&sorted[index+col]?.id.startsWith(prefix)){
                const pick=sorted[index+col];
                const box={id:"act:"+pick.id,label:pick.label,x:x+12+cell*col,y,w:cell-5,h};
                labels.set(box,[pick.label]);rows.push(box);col++;
              }
              index+=col-1;y+=h+6;continue;
            }
          }
          if(edgeId.test(item.id)&&b.selectedBlock?.type==="room"){
            if(!diagram){
              const plan=roomPlan(b.selectedBlock,w-24,160,sockets(b.state.blocks,b.state.joints)[b.pick!.index]);
              diagram={y,plan};
              y+=165;
            }
            const edge=diagram.plan[Number(edgeId.exec(item.id)![2])];
            if(item.on)diagram.selected=edge.on;
            rows.push({id:"act:"+item.id,x:x+12+edge.mid.x-19,y:diagram.y+edge.mid.y-19,w:38,h:38});
            continue;
          }
          const faceChoice = item.id.startsWith("fg-far-tile-")?"scenery":item.id.startsWith("fg-cast-character-")?"character":item.id.startsWith("fg-cast-mode-")?"mode":build&&item.picture&&/^fg-room-wall-(window|passage|pair)$/.test(item.id)?"opening":/^(fg-room-card-|fg-decal-card-|fg-new-card-)/.test(item.id)?"card":name.startsWith("Stairs ")?"draw":name==="Build"&&item.id.startsWith("fg-wrist-")?"build":item.id.startsWith("fg-fitting-")&&item.picture?"fitting":/^fg-room-wall-(door-)?top-|^fg-skin-draw-(way|top|part)-/.test(item.id)?"top":item.slider||/^fg-skin-draw-(real|close)$/.test(item.id)?undefined:/^fg-skin-(face|side|draw|look|stay|pattern|use)-/.exec(item.id)?.[1];
          if (faceChoice || item.id.startsWith("fg-studio-import-axis-") || riverChoice(item.id) || /^fg-day-(weather|preset|orbit-body)-/.test(item.id)) {
            // Give each choice its own ray target, matching the desktop rows.
            const columns = faceChoice==="draw"||faceChoice==="stay"||item.id.startsWith("fg-skin-draw-part-")?2:item.id.startsWith("fg-room-wall-top-")?4:item.id.startsWith("fg-day-preset-") || faceChoice === "fitting" || faceChoice === "look" || faceChoice === "pattern" || faceChoice === "use" ? 4 : 3;
            const height = faceChoice && item.picture ? 84 : 41;
            const prefix = faceChoice==="look"?"fg-skin-look-":item.id.slice(0, item.id.lastIndexOf("-") + 1);
            const width = (w - 24) / columns - 4;
            let col = 0;
            while (col < columns && sorted[index + col]?.id.startsWith(prefix) && (faceChoice!=="opening" || !!sorted[index+col].picture)) {
              const choice = sorted[index + col];
              const box = { id:"act:" + choice.id, x:x+12+(width+4)*col, y, w:width, h:height };
              rows.push(box);
              labels.set(box, [choice.label]);
              col++;
            }
            index += col - 1;
            y += height + 4;
            continue;
          }
          // A slider whose value can be typed has a box after its track that opens the number keys, a ray target of its own.
          const exact = !!item.slider && items.get(item.id + EXACT_ROW)?.kind === "field";
          const side = exact ? 50 : 0;
          const lines = wrap(item.label, w - (item.picture ? 76 : 48) - side);
          const h = library&&item.id==="fg-plant-preview"?240:item.id==="fg-elevation-graph" || item.id==="fg-ground-chart" ? 203 : (item.slider ? 56 : 41) + (lines.length - 1) * 19 + (item.detail ? 17 : 0);
          const box = { id: "act:" + item.id, x: x + 12, y, w: w - 28 - side, h };
          labels.set(box, lines);
          rows.push(box);
          if (exact) {
            const keys = { id: "act:" + item.id + EXACT_ROW, x: x + w - 12 - side, y, w: side - 4, h };
            labels.set(keys, ["123"]);
            rows.push(keys);
          }
          y += h + 4;
        }
      }
      const more = !root && !page && f.panel === "build";
      const content = y - start + (more ? 46 : 0);
      const viewport = { y: start, h: Math.min(limit, content) };
      const scroll = Math.min(offset, Math.max(0, content - limit));
      panel(x, top, w, start - top + viewport.h + 10);
      if(recents)armRecent(f,button,x,start-81,w);
      header("Tool", x + 16, top + 28);
      text(title === "Sky" ? "Sky & lighting" : title, x + 76, top + 28, 17, ink, 680, w - 164);
      button("close", "Done", x + w - 76, top + 9, 66, 38, false, undefined, false, true);
      rect(x, top + 55, w, 1, 0, "#494949");
      if (guest) {
        const stops = items.has("arm-stop"), room = w - 112;
        rect(x + 1, top + 56, w - 2, 51, 0, "#2b2b2b");
        rect(x, top + 107, w, 1, 0, "#494949");
        button("act:arm-guest", "", x + 8, top + 61, room, 42);
        fixed.at(-1)!.label = guest.label;
        text(guest.label, x + 17, top + 82, 15, ink, 600, room - 34);
        text("›", x + room - 6, top + 81, 20, muted, 600, 20, true);
        if (stops) button("act:arm-stop", "Stop", x + w - 96, top + 61, 86, 42, true);
      }
      g.save();
      g.beginPath();
      g.rect(x, start, w, viewport.h);
      g.clip();
      g.translate(0, -scroll);
      if(page==="draw")shapeGuide(g,x+15,start,w-30);
      for (const head of heads) {
        if (head.y > start + 18) rect(x + 14, head.y - 14, w - 28, 1, 0, "#484848");
        header(head.label, x + 17, head.y);
      }
      if(diagram){
        g.save();g.translate(x+12,diagram.y);drawPlan(g,diagram.plan,diagram.selected);g.restore();
      }
      for (const box of rows) {
        if(diagram && edgeId.test(box.id.slice(4)))continue;
        const { x: bx, y: by, w: bw, h, id } = box;
        if (by + h < start + scroll || by > start + scroll + limit) continue;
        const i = items.get(id.slice(4))!;
        const on = i.on || i.tone === "primary",
          hover = id === hot;
        const color = on ? dark : i.faint ? muted : ink;
        if (i.kind !== "line")
          rect(
            bx,
            by,
            bw,
            h,
            6,
            on ? "#eee" : hover ? "#505050" : "#333",
            hover ? "white" : i.tone === "warn" ? "#aaa" : undefined,
          );
        const picture = i.picture?.();
        if(library&&picture&&i.id.startsWith("fg-plant-")){
          const preview=i.id==="fg-plant-preview";
          const wide=/^fg-plant-(wood-|stored-|fern-falls)/.test(i.id)||(preview&&items.has("fg-plant-mix-add"));
          const size=Math.min(h-36,(bw-8)/(wide?1.75:1)),pw=size*(wide?1.75:1);
          g.drawImage(picture,bx+(bw-pw)/2,by+4,pw,size);
          text(i.label,bx+bw/2,by+h-16,15,color,600,bw-10,true);
          continue;
        }
        if (i.id.startsWith("fg-far-tile-")||/^fg-cast-(character|mode)-/.test(i.id)||(picture&&(build&&i.id.startsWith("fg-room-wall-")||/^(fg-fitting-|fg-room-card-|fg-decal-card-)/.test(i.id)))||/^fg-skin-(face|side|draw|look|stay|pattern|use)-/.test(i.id)) {
          if (picture) g.drawImage(picture, bx + (bw - 56) / 2, by + 4, 56, 56);
          text(i.label, bx + bw / 2, by + (picture ? h - 12 : h / 2), 13, color, 600, bw - 6, true);
          continue;
        }
        if((i.id==="fg-elevation-graph"||i.id==="fg-ground-chart") && picture){
          g.drawImage(picture,bx+5,by+4,bw-10,h-32);
          text(i.id==="fg-ground-chart" ? "Next material" : "Select next point",bx+bw/2,by+h-15,15,color,600,bw-10,true);
          continue;
        }
        if (picture && by + (h - 26) / 2 >= start + scroll && by + (h + 26) / 2 <= start + scroll + viewport.h) {
          if (on) rect(bx + 5, by + (h - 32) / 2, 32, 32, 5, "#333");
          g.drawImage(picture, bx + 8, by + (h - 26) / 2, 26, 26);
        }
        const swatch=i.kind==="swatch"&&i.color&&by+8>=start+scroll&&by+h-8<=start+scroll+viewport.h;
        if(swatch)rect(bx+9,by+h/2-9,24,18,3,i.color!,muted);
        if (isExactRow(i.id, i, id => items.get(id))) {
          text("123", bx + bw / 2, by + h / 2, 14, color, 600, bw, true);
          continue;
        }
        const dx = picture||swatch ? 43 : 12;
        const lines = labels.get(box)!;
        const number=precision.enabled ? (i.slider as StudioSlider|undefined)?.studio : undefined;
        const value = number && !number.choices && i.slider
          ? precisionWords(number.pending ?? i.slider.value()+number.min,number.unit)
          : i.slider?.text?.() ?? "";
        const inset = i.slider ? Math.max(65, g.measureText(value).width + 26) : 0;
        lines.forEach((line, j) =>
          text(
            line,
            bx + dx,
            by + (h - (i.slider ? 19 : 0) - (i.detail ? 17 : 0) - (lines.length - 1) * 19) / 2 + 19 * j,
            15,
            i.kind === "line" ? (i.tone === "warn" ? "#ff9d8f" : i.id === "fg-kept" ? ink : muted) : color,
            on ? 650 : 500,
            bw - dx - 10 - inset,
          ),
        );
        if (i.detail) text(i.detail, bx + dx, by + h - 14, 13, on ? "#444" : muted, 500, bw - dx - 10);
        if (number && !number.choices && i.slider) {
          const n=number.pending ?? i.slider.value()+number.min;
          const limit=n===number.min?" · min":n===number.min+i.slider.max()?" · max":"";
          text("↔  "+value+limit,bx+dx,by+h-16,15,ink,600,bw-dx-8);
        } else if (i.slider) {
          const t = track(box, value);
          const p = Math.max(0, Math.min(1, i.slider.value() / Math.max(1, i.slider.max())));
          const yy = by + h - 16;
          if (i.id === "fg-day-time") {
            const ramp = g.createLinearGradient(t.left, yy, t.left + t.wide, yy);
            for (const [at, color] of clockStops) ramp.addColorStop(at, color);
            rect(t.left, yy - 4, t.wide, 8, 4, ramp);
          } else {
            rect(t.left, yy - 2, t.wide, 4, 2, "#797979");
            rect(t.left, yy - 2, t.wide * p, 4, 2, ink);
          }
          g.beginPath();
          g.arc(t.left + t.wide * p, yy, 6, 0, 2 * Math.PI);
          g.fillStyle = ink;
          g.fill();
          text(value, t.left + t.wide + 10, yy, 13, ink, 600, bx + bw - t.left - t.wide - 13);
        }
      }
      if (more) {
        const r = { id: "act:arm-properties", label: "All editor settings ›", x: x + 12, y, w: w - 28, h: 41 };
        rows.push(r);
        rect(r.x, y, r.w, r.h, 6, hot === r.id ? "#505050" : "#333");
        text(r.label, r.x + 12, y + 20, 15);
      }
      g.restore();
      if (content > limit) {
        const thumb = Math.max(20, (limit * limit) / content);
        rect(x + w - 9, start, 4, limit, 2, "#424242");
        rect(x + w - 9, start + ((limit - thumb) * scroll) / (content - limit), 4, thumb, 2, "#aaa");
      }
      if(buildBar&&mode.view){
        panel(650,124,166,b.hasRoof?192:146);
        button("act:arm-b-Top","Top",656,130,154,42,mode.projection==="Top");
        button("act:arm-b-Side","Side",656,176,154,42,mode.projection==="Side");
        button("act:arm-b-"+(f.view.active?"table":"stand"),f.view.active?"On the table":"Stand inside",656,b.hasRoof?268:222,154,42);
        if(b.hasRoof)button("act:arm-b-inside","Look inside",656,222,154,42,b.roofs.cutaway);
      }
      if(mode?.menu){
        for(let i=fixed.length-1;i>=0;i--){
          const r=fixed[i];
          if(r.x<215&&r.y>56&&r.y<216)fixed.splice(i,1);
        }
        panel(41,61,174,154);armMenu(f,button);
      }
      return { panels, fixed, rows, viewport, content };
    },
  };
}
