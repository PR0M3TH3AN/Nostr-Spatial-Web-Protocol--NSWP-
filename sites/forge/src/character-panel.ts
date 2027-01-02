import { chrFileMax } from "./character-import.js";
import { entrance } from "./entities.js";
import * as T from "three";
import type { UiAction, WorldSheet, WorldButton } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Model } from "./studio-model.js";
import { decodeDraft } from "./studio-model.js";
import { chrNames, type ChrName } from "./character-examples.js";
import {
  chrGestures,
  chrTimes,
  type ChrGesture,
  type ChrWhen,
  type ChrCommand,
  type ChrDraft,
} from "./character-commands.js";
import { chrStyle, chrWalks, chrChoices, chrJointLabel } from "./character-movement.js";
import { ChrCards, chrJointPicture } from "./character-cards.js";
import { ChrCompany, chrModes, type ChrMode, type ChrOrder, type ChrVisitor } from "./character-company.js";
import { ChrCast } from "./character-cast.js";
import { chrFlat, chrPoint, type ChrGround } from "../../../packages/sdk/src/characters/index.js";
import { chrStep } from "./character-course.js";
import { panelLayout } from "./panel-layout.js";

const chrSection = "characters";
const chrTitle = (name: string) => (name === "spirit" ? "Lantern spirit" : name.charAt(0).toUpperCase() + name.slice(1));
const chrLabels = {
  knee: "Is this the knee?",
  piece: "This model is one piece, so its legs can’t move yet. It can stand, turn and hover.",
};

// The kit owns ray tests, scrolling and press dispatch. Large targets share
// the same action ids as the desk and the ordinary list at larger text sizes.
function chrWrist(key: string): WorldSheet {
  return {
    key,
    width: 1100,
    height: 760,
    draw(g, section, hot, offset) {
      const fixed: WorldButton[] = [],
        rows: WorldButton[] = [];
      const viewport = { y: 80, h: 667 };
      function text(label: string, x: number, y: number, w: number) {
        g.fillStyle = "#f8f7ed";
        g.font = "600 23px system-ui";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(label, x, y, w);
      }
      function button(box: WorldButton, active = false) {
        const { x, y, w, h } = box;
        g.fillStyle = hot === box.id ? "#536267" : active ? "#21675a" : "#333c40";
        g.beginPath();
        g.roundRect(x, y, w, h, 14);
        g.fill();
        text(box.label ?? "", x + w / 2, y + h - 31, w - 28);
      }
      g.fillStyle = "#1f2528";
      g.fillRect(0, 0, 1100, 760);
      text("Characters", 131, 40, 238);
      text("This visit only", 554, 40, 400);
      fixed.push({ x: 907, y: 10, w: 172, h: 60, id: "close", label: "Done" });
      button(fixed[0]);
      let y = 0,
        col = 0,
        previous = 0,
        lastHeight = 0;
      g.save();
      g.beginPath();
      g.rect(0, viewport.y, 1100, viewport.h);
      g.clip();
      g.translate(0, viewport.y - offset);
      for (const item of section.items) {
        const picture = item.picture?.();
        const columns =
          item.kind === "line" || item.id.endsWith("-picture")
            ? 1
            : item.id.startsWith("chr-walk-")
              ? 4
              : item.kind === "tile" || item.id.startsWith("chr-mode-")
                ? 3
                : 2;
        if (previous !== columns || col >= columns) {
          if (col) y += lastHeight + 12;
          col = 0;
        }
        const step = 1068 / columns,
          h = item.id.endsWith("-picture") ? 266 : item.kind === "tile" ? 221 : 74,
          w = step - 12,
          x = 22 + step * col;
        const box = { x, y, w, h, id: "act:" + item.id, label: item.label, off: item.kind === "line" };
        if (item.kind === "line") text(item.label, 550, y + 35, 1030);
        else {
          rows.push(box);
          button(box, !!item.on);
          if (picture) {
            const side = h - 66;
            g.drawImage(picture, x + (w - side) / 2, y + 6, side, side);
          }
        }
        previous = columns;
        col++;
        lastHeight = h;
      }
      g.restore();
      return { fixed, rows, viewport, content: y + lastHeight + 12 };
    },
  };
}

export function chrPanel(kit: WorldKit, forge?: Forge) {
  const c = kit.controls,
    renderer = kit.drawnWith?.renderer;
  const parent = forge?.group ?? kit.scene;
  const eye = new T.Vector3(),
    direction = new T.Vector3();
  const people: ChrVisitor[] = [{ session: "local", head: eye }];
  const ground: ChrGround = forge
    ? (x, z, h, margin, out) => {
        const y = forge.footing(forge.recipe(), x, z, h + 0.36);
        return y !== null && (margin < 0.19 || forge.blockout.bodyClear(x, y, z, 1.55)) && chrFlat(x, z, y, margin, out);
      }
    : (x, z, _, margin, out) => Math.max(Math.abs(x), Math.abs(z)) < 5.95 - margin && chrFlat(x, z, 0, margin, out);
  const company = new ChrCompany(ground);
  let world = forge?.reviewWorld();
  const previewAt = new T.Matrix4(),
    inverse = new T.Matrix4(),
    base = new T.Matrix4();
  let trying = -1;

  let cast: ChrCast | undefined, cards: ChrCards | undefined;
  let selected = 0,
    last = -200,
    debt = 0,
    revision = 0,
    requested = -1000,
    move = false,
    mirror = true,
    visible = true;
  function indexOf(id: number) {
    for (let j = 0; j < company.members.length; j++) if (company.members[j].id === id) return j;
    return -1;
  }
  let pending: ChrMode | undefined,
    scopeFor = 0;
  let place: "home" | "joints" | "movement" = "home",
    joint = 0,
    front = false,
    shaping = 0,
    linked = 0;
  let pendingEdit: ChrCommand[] | undefined;
  let strip: ChrCards | undefined, choices: ReturnType<typeof chrChoices> | undefined, shownDraft: ChrDraft | undefined;
  let picture: ReturnType<typeof chrJointPicture> | undefined,
    pictured: ChrDraft | undefined,
    view = "";
  let wristSeen = -1000;
  const current = () => company.members[indexOf(selected)];
  const studio = () => forge?.bench?.draft.model;
  const xr = () => !!renderer?.xr.isPresenting;
  const desk = document.createElement("aside"),
    root = desk.attachShadow({ mode: "open" });
  desk.hidden = true;
  desk.setAttribute("aria-label", "Characters");
  const style = document.createElement("style");
  style.textContent =
    panelLayout +
    `
 :host{position:fixed;z-index:14;--start:max(var(--below,clamp(10px,6dvh,58px)),calc(var(--nswp-cover-top,0px) + 10px));--end:max(128px,calc(var(--nswp-cover-bottom,0px) + 12px));inset:var(--start) 16px auto auto;width:min(570px,93vw);max-height:calc(100dvh - var(--start) - var(--end) - env(safe-area-inset-bottom));overflow:auto;overscroll-behavior:contain;color:#f6f5ee;background:#202527fa;border:1px solid #586064;border-radius:18px;padding:16px;font:500 15px/1.4 system-ui;box-sizing:border-box}
 :host([hidden]){display:none}header{display:flex;gap:12px;align-items:center;margin-bottom:12px}strong{font-size:21px}small{color:#c8d3d6;flex:1}
 main{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px}
 button{grid-column:span 6;border:2px solid transparent;border-radius:12px;min-height:52px;background:#333c40;color:inherit;font:inherit;font-weight:600;cursor:pointer;overflow:hidden}
 button:hover,button:focus-visible{border-color:#b3f2dc}button[aria-pressed=true]{background:#21675a;border-color:#8aeacb}
 button.tile,button.mode{grid-column:span 4;padding:0 0 9px}button.mode{padding:6px} button[data-id$="-picture"]{grid-column:1/-1;width:min(100%,276px);justify-self:center}
 button[data-id$="-picture"] canvas{width:100%;max-height:none;touch-action:none;cursor:crosshair}
 button.tile[data-id^="chr-walk-"]{grid-column:span 3}
 button[data-id^="chr-walk-"] canvas, button[data-id^="chr-gesture-"] canvas{max-height:108px}
 header{position:sticky;top:-16px;z-index:1;background:#202527;padding-block:4px}
 canvas{display:block;width:100%;height:auto;max-height:clamp(86px,calc((100dvh - 460px)/2),158px);object-fit:contain;margin:0 auto 7px}p{grid-column:1/-1;font-size:17px;margin:6px}
 header button{padding:0 20px} @media(max-width:480px){:host{right:3vw;padding:10px}button.tile,button.tile[data-id^="chr-walk-"]{grid-column:span 6}}
 `;
  const header = document.createElement("header"),
    main = document.createElement("main");
  const title = document.createElement("strong"),
    note = document.createElement("small"),
    done = document.createElement("button");
  title.textContent = "Characters";
  note.textContent = "This visit only";
  done.textContent = "Done";
  let handLab: ReturnType<typeof import("./character-hands.js").characterHands> | undefined;
  let handGeneration = 0;
  function closeHands() {
    handGeneration++;
    handLab?.dispose();
    handLab = undefined;
  }
  done.onclick = () => {
    closeHands();
    desk.hidden = true;
  };
  header.append(title, note, done);
  root.append(style, header, main);
  document.body.append(desk);
  const tiles = new Map<HTMLCanvasElement, () => CanvasImageSource | null>();
  let page = "";
  function refresh() {
    closeHands();
    const next = selected + "/" + place + "/" + Boolean(pending || pendingEdit);
    if (next !== page) {
      desk.scrollTop = 0;
      page = next;
    }
    if (place !== "movement" || current()?.draft !== shownDraft) {
      strip?.dispose();
      strip = undefined;
      shownDraft = undefined;
      choices = undefined;
      if (place === "movement" && current()) {
        shownDraft = current().draft;
        choices = chrChoices(shownDraft);
      }
    }
    revision++;
    c.add();
    if (desk.hidden) return;
    const scroll = desk.scrollTop;
    main.replaceChildren();
    tiles.clear();
    for (const row of c.view().sections.find((s) => s.id === chrSection)?.items ?? []) {
      if (row.kind === "line") {
        const line = document.createElement("p");
        line.textContent = row.label;
        main.append(line);
        continue;
      }
      const button = document.createElement("button");
      button.dataset.id = row.id;
      if (row.on !== null) button.setAttribute("aria-pressed", String(row.on));
      if (row.id.startsWith("chr-mode-")) button.className = "mode";
      if (row.picture) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = row.id.endsWith("-picture") ? 256 : 144;
        if (row.id.endsWith("-picture")) handlePoints(canvas);
        button.className = "tile";
        button.append(canvas);
        tiles.set(canvas, row.picture);
      }
      button.append(row.label);
      button.onclick = () => {
        c.run(row.id);
      };
      main.append(button);
    }
    repaint();
    desk.scrollTop = scroll;
  }
  function repaint() {
    for (const [canvas, get] of tiles) {
      const image = get();
      if (image) canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    }
  }
  function open() {
    if (xr()) {
      refresh();
      c.signal("show:" + chrSection);
    } else {
      desk.hidden = false;
      refresh();
    }
  }
  function run(...changes: ChrOrder[]) {
    const result = company.run(changes, "local", people);
    if (!result.ok) {
      c.say(result.error);
      return false;
    }
    if (result.created.length) selected = result.created[0];
    if (!current()) selected = 0;
    refresh();
    return true;
  }
  function visitor() {
    // The tabletop scales and rotates around the viewer. Its inverse
    // headset position is not a walking destination inside the model.
    if (forge?.view.active) {
      const at = entrance(forge.blockout.state.entities);
      eye.set(at.x / 1000, (at.floor === undefined ? forge.groundOffset : at.floor / 1000) + 1.6, at.z / 1000);
    } else parent.worldToLocal(eye.copy(kit.head));
  }
  function put(name?: ChrName, model = studio(), glb?: Uint8Array) {
    if (!name && !model && !glb) {
      c.say("Open a model in Studio first.");
      return;
    }
    const cam = kit.drawnWith?.camera;
    direction.set(0, 0, -1);
    if (cam) direction.set(0, 0, -1).transformDirection(cam.matrixWorld);
    let yaw = Math.atan2(-direction.x, -direction.z);
    const overview = forge?.view.active;
    if (overview) yaw = (entrance(forge!.blockout.state.entities).yaw * Math.PI) / 180;
    const x = eye.x,
      z = eye.z,
      y = eye.y - (overview ? 1.6 : kit.head.y || 1.6);
    const places = Array.from({ length: 20 }, (_, k) => {
      const angle = yaw + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.32;
      const dist = 2.6 + (k > 10 ? 0.7 : 0);
      return { x: x - dist * Math.sin(angle), y, z: z - dist * Math.cos(angle), yaw: angle };
    });
    for (const [k, at] of places.entries()) {
      const result = company.run(
        [glb ? { do: "import", glb, at: places } : name ? { do: "put", name, at } : { do: "bring", model: model!, at }],
        "local",
        people,
      );
      if (result.ok) {
        forge?.closeStudio();
        selected = result.created[0];
        place = "home";
        joint = 0;
        front = false;
        scopeFor = 0;
        if (model === studio() && !name && !glb) linked = selected;
        if (forge && !name && overview) {
          const angle = Math.atan2(-direction.x, -direction.z);
          previewAt
            .makeRotationY(angle)
            .setPosition(
              kit.head.x - 2.45 * Math.sin(angle) - 0.42 * Math.cos(angle),
              0,
              kit.head.z - 2.45 * Math.cos(angle) + 0.42 * Math.sin(angle),
            );
          const m = current()!;
          previewAt
            .multiply(new T.Matrix4().makeRotationY(-m.at.yaw))
            .multiply(new T.Matrix4().makeTranslation(-m.home.x, -m.home.y, -m.home.z));
          trying = selected;
        }
        move = false;
        mirror = true;
        refresh();
        return;
      }
      if (glb || k === 19 || !result.error.startsWith("Choose a clear")) {
        c.say(result.error);
        return;
      }
    }
  }
  c.addSection({
    id: chrSection,
    label: "Characters",
    workspace: () => {
      wristSeen = performance.now();
      return chrWrist("chr-" + revision);
    },
  });
  const menu = c.worldTile;
  c.worldMenu(
    menu
      ? { ...menu, tabs: [...(menu.tabs ?? []), chrSection] }
      : { name: "Characters", deskArch: true, tabs: [chrSection] },
  );
  const add = (
    id: string,
    label: UiAction["label"],
    act: UiAction["act"],
    hidden: () => boolean,
    extra: Partial<UiAction> = {},
  ) => c.add({ id: "chr-" + id, section: chrSection, label, act, hidden, ...extra });
  const picked = () => !!current();
  function show(life = false) {
    pending = undefined;
    pendingEdit = undefined;
    selected = 0;
    place = "home";
    visitor();
    if (life && shaping && studio() && indexOf(shaping) >= 0) {
      selected = shaping;
      if (run({ do: "edit", id: selected, steps: [{ do: "model", model: studio()! }] })) {
        shaping = 0;
        forge?.closeStudio();
        open();
      }
      return;
    }
    if (life) put();
    open();
  }
  if (!forge)
    c.add({
      id: "fg-studio-characters",
      section: "travel",
      label: "Characters",
      act: () => show(),
      hidden: xr,
      hotbar: true,
    });
  add("hand-lab", "Glove fit & calibration", async () => {
    if (!renderer || xr()) return;
    const generation = ++handGeneration;
    try {
      const { characterHands } = await import("./character-hands.js");
      if (generation !== handGeneration || xr()) return;
      handLab?.dispose();
      desk.hidden = false;
      tiles.clear();
      desk.scrollTop = 0;
      handLab = characterHands(renderer, main, refresh);
    } catch {
      refresh();
      c.say("Glove preview unavailable.");
    }
  }, () => !renderer || xr() || picked());
  chrNames.forEach((name, i) =>
    add("put-" + name, chrTitle(name), () => put(name), picked, {
      kind: "tile",
      picture() {
        requested = performance.now();
        return cards?.picture(i) ?? null;
      },
    }),
  );
  add(
    "models",
    "From my models",
    () => put(),
    () => picked() || !studio(),
  );
  add(
    "file",
    "Bring a model file",
    () => {
      const openedIn = world;
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".glb,model/gltf-binary,.json,application/json";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          if (/\.glb$/i.test(file.name)) {
            if (file.size > chrFileMax) {
              c.say("Choose a GLB up to 4 MiB.");
              return;
            }
            const glb = new Uint8Array(await file.arrayBuffer());
            if (openedIn === forge?.reviewWorld()) put(undefined, undefined, glb);
            return;
          }
          if (file.size > 48000) throw Error();
          const m = decodeDraft(await file.text());
          if (openedIn === forge?.reviewWorld()) put(undefined, m);
        } catch {
          c.say("Choose Studio JSON or a rigged Blender model saved as binary GLB.");
        }
      };
      input.click();
    },
    () => picked() || xr(),
  );
  add(
    "file-help",
    "Studio JSON or a rigged GLB · How to export",
    () =>
      c.say(
        "In Blender, select one person and armature. Export GLB with skinning and normals, four weights, solid colours and up to 9,000 triangles. Leave out images and compression.",
      ),
    () => picked() || xr(),
  );
  add(
    "title",
    () => {
      const m = current();
      if (pendingEdit) return "Change " + chrTitle(m?.name ?? "") + "?";
      if (pending) return chrTitle(m?.name ?? "") + " · " + chrModes[pending];
      return m?.question
        ? chrLabels[m.question]
        : m?.preview
          ? m.draft.rig.legs.length
            ? "Your model can walk."
            : "Your model can hover."
          : chrTitle(m?.name ?? "") + " · " + chrModes[m?.mode ?? "stay"];
    },
    () => {},
    () => !picked(),
    { kind: "line" },
  );

  const copies = () => {
    const m = current();
    return company.members.filter(
      (v) => !v.preview && m && (v.id === m.id || (m.draft.example && v.draft.example === m.draft.example)),
    );
  };
  function edit(...steps: ChrCommand[]) {
    if (scopeFor === -selected) {
      run(...copies().map((m): ChrOrder => ({ do: "edit", id: m.id, steps })));
      return;
    }
    if (scopeFor !== selected && copies().length > 1) {
      pendingEdit = steps;
      refresh();
      return;
    }
    run({ do: "edit", id: selected, steps });
  }
  function chooseScope(all: boolean) {
    if (pendingEdit) {
      const steps = pendingEdit;
      pendingEdit = undefined;
      scopeFor = all ? -selected : selected;
      run(...(all ? copies() : [current()]).map((m): ChrOrder => ({ do: "edit", id: m.id, steps })));
      return;
    }
    const mode = pending;
    if (!mode) return;
    pending = undefined;
    scopeFor = all ? -selected : selected;
    const ids = all ? copies().map((m) => m.id) : [selected];
    run(...ids.map((id): ChrOrder => ({ do: "mode", id, mode })));
  }
  add(
    "only",
    "Only this one",
    () => chooseScope(false),
    () => !pending && !pendingEdit,
  );
  add(
    "all",
    () => {
      const n = copies().length;
      return n === 2 ? "Both" : "All " + (["three", "four", "five", "six"][n - 3] ?? n);
    },
    () => chooseScope(true),
    () => !pending && !pendingEdit,
  );
  for (const mode of Object.keys(chrModes) as ChrMode[])
    add(
      "mode-" + mode,
      chrModes[mode],
      () => {
        if (scopeFor === -selected) {
          run(...copies().map((m): ChrOrder => ({ do: "mode", id: m.id, mode })));
        } else if (scopeFor !== selected && copies().length > 1) {
          pending = mode;
          refresh();
        } else run({ do: "mode", id: selected, mode });
      },
      () => !picked() || !!current()?.preview || !!pending || !!pendingEdit || place !== "home",
      { on: () => current()?.mode === mode },
    );
  add(
    "scope",
    "Editing all copies · Change to only this one",
    () => {
      scopeFor = selected;
      refresh();
    },
    () => !picked() || scopeFor !== -selected || !!pending || !!pendingEdit || copies().length < 2,
  );
  const busy = () => !picked() || !!current()?.question || !!pending || !!pendingEdit;
  const joints = () => !busy() && place === "joints";
  const moving = () => !busy() && place === "movement";
  const selectedJoint = () => current()?.draft.rig.bones[joint];
  const hasTail = () => !!current() && Object.values(current().draft.rig.parts).includes(3);
  const checking = () => current()?.question === "knee";
  const label = () => chrJointLabel(selectedJoint()?.name ?? "Joint", current()?.draft.rig.legs.length ?? 0);
  function select(index: number) {
    const rig = current().draft.rig;
    joint = (index + rig.bones.length) % rig.bones.length;
    if (joint === 3 && !hasTail()) joint = index === 3 ? 4 : 0;
    if (joint >= rig.bones.length) joint = 0;
    refresh();
  }
  function moveJoint(axis: "x" | "y" | "z", sign: number) {
    const b = checking() ? current().draft.rig.bones[current().draft.rig.legs[0].first + 1] : selectedJoint();
    if (!b) return;
    const at = { ...b.rest, [axis]: b.rest[axis] + 0.01 * sign };
    if (checking()) run({ do: "knee", id: selected, at, mirror });
    else edit({ do: "move", bone: b.name, at, mirror: mirror && b.mirror !== undefined });
  }
  function handlePoints(canvas: HTMLCanvasElement) {
    let start: { x: number; y: number; index: number } | undefined;
    canvas.onpointerdown = (e) => {
      if (!picture || !current()) return;
      start = undefined;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width,
        y = (e.clientY - rect.top) / rect.height;
      let best = 0.085;
      for (const p of picture.points) {
        if (checking() && p.index !== current().draft.rig.legs[0].first + 1) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < best || (d === best && p.index === joint)) {
          best = d;
          start = { x, y, index: p.index };
        }
      }
      if (start) canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointercancel = () => {
      start = undefined;
      repaint();
    };
    canvas.onpointermove = (e) => {
      if (!start || !picture) return;
      const ctx = canvas.getContext("2d")!,
        rect = canvas.getBoundingClientRect();
      ctx.drawImage(picture.tile, 0, 0);
      ctx.beginPath();
      ctx.arc(
        ((e.clientX - rect.left) * 256) / rect.width,
        ((e.clientY - rect.top) * 256) / rect.height,
        10,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = "#ffe469";
      ctx.fill();
    };
    canvas.onpointerup = (e) => {
      if (!start || !picture || !current()) return;
      const { x, y, index } = start;
      start = undefined;
      const rect = canvas.getBoundingClientRect(),
        scale = picture.span * 2;
      const dx = (e.clientX - rect.left) / rect.width - x,
        dy = (e.clientY - rect.top) / rect.height - y;
      const b = current().draft.rig.bones[index],
        axis = front && !checking() ? "x" : "z";
      if (!b) return;
      joint = index;
      if (Math.hypot(dx, dy) < 0.008) {
        move = true;
        refresh();
        return;
      }
      const at = { ...b.rest, y: b.rest.y - dy * scale, [axis]: b.rest[axis] + dx * scale };
      if (checking()) run({ do: "knee", id: selected, at, mirror });
      else edit({ do: "move", bone: b.name, at, mirror: mirror && b.mirror !== undefined });
      repaint();
    };
  }
  function image() {
    const m = current();
    if (!m || !renderer) return null;
    const index = checking() ? m.draft.rig.legs[0].first + 1 : joint;
    const key = index + "/" + front + "/" + checking();
    if (pictured !== m.draft || key !== view) {
      picture = chrJointPicture(renderer, company.actors[indexOf(selected)], index, !checking() && front, checking());
      pictured = m.draft;
      view = key;
    }
    return picture?.tile ?? null;
  }
  add(
    "shape",
    "Shape",
    () => {
      if (!forge || selected !== linked) return;
      if (!c.run("fg-tab-studio")) {
        c.say("Open Studio to edit the shape.");
        return;
      }
      shaping = selected;
      desk.hidden = true;
      if (xr()) c.signal("show:forge");
      c.say("Change the shape, then press Bring it to life to keep this walk.");
    },
    () => busy() || !forge || selected !== linked || !studio(),
  );
  add(
    "joints",
    "Joints",
    () => {
      place = place === "joints" ? "home" : "joints";
      front = false;
      joint = current().draft.rig.legs.length ? current().draft.rig.legs[0].first + 1 : 2;
      refresh();
    },
    busy,
    { on: () => joints() },
  );
  add(
    "movement",
    () => (current()?.preview && place !== "movement" ? "Change how it walks" : "Movement"),
    () => {
      place = place === "movement" ? "home" : "movement";
      refresh();
    },
    busy,
    { on: () => moving() },
  );
  add(
    "knee-picture",
    "Knee",
    () => {
      move = true;
      refresh();
    },
    () => !checking(),
    { kind: "tile", picture: image },
  );
  add(
    "joint-help",
    () => (xr() ? "Choose a joint and move it with + or −." : "Drag a joint or move it with + or −."),
    () => {},
    () => !joints(),
    { kind: "line" },
  );
  add(
    "joint-picture",
    label,
    () => {
      front = !front;
      refresh();
    },
    () => !joints(),
    { kind: "tile", picture: image },
  );
  add(
    "previous",
    "Previous joint",
    () => select(joint === 4 && !hasTail() ? 2 : joint - 1),
    () => !joints(),
  );
  add(
    "next",
    "Next joint",
    () => select(joint + 1),
    () => !joints(),
  );
  add(
    "front",
    () => (front ? "See from the side" : "See from the front"),
    () => {
      front = !front;
      refresh();
    },
    () => !joints(),
  );
  add(
    "mirror",
    "Same on the other side",
    () => {
      mirror = !mirror;
      refresh();
    },
    () => !((joints() && selectedJoint()?.mirror !== undefined) || (move && checking())),
    { on: () => mirror },
  );
  add(
    "separate",
    "Show me how to separate the legs",
    () => c.say("In Studio, make each thigh, shin and foot a separate part. Copy them to the other side."),
    () => current()?.question !== "piece",
  );
  add(
    "yes",
    () => (current()?.question === "piece" ? "Use it like that" : "Yes"),
    () => {
      move = false;
      run({ do: "accept", id: selected });
    },
    () => !current()?.question,
  );
  add(
    "move",
    "Move it",
    () => {
      move = true;
      refresh();
    },
    () => current()?.question !== "knee" || move,
  );
  for (const axis of ["y", "z", "x"] as const)
    for (const sign of [-1, 1]) {
      add(
        "joint-" + axis + sign,
        { x: "Across", y: "Height", z: "Forward" }[axis] + (sign > 0 ? " +" : " −"),
        () => moveJoint(axis, sign),
        () => !joints() && !(move && checking() && axis !== "x"),
      );
    }
  const tile = (index: () => number) => () => {
    requested = performance.now();
    return strip?.picture(index()) ?? null;
  };
  add(
    "walk-current",
    "My walk",
    () => {
      strip?.dispose();
      strip = undefined;
      requested = performance.now();
    },
    () => !moving(),
    { kind: "tile", picture: tile(() => 0) },
  );
  chrWalks.forEach((name, i) =>
    add(
      "walk-" + i,
      name,
      () => edit(...chrStyle(current().draft, i)),
      () => !moving(),
      { kind: "tile", picture: tile(() => i + 1) },
    ),
  );
  for (const name of ["pace", "weight", "limp"] as const)
    for (const delta of [-1, 1]) {
      const labels = { pace: ["Slower", "Faster"], weight: ["Lighter", "Heavier"], limp: ["Less limp", "More limp"] };
      add(
        "dial-" + name + delta,
        () =>
          labels[name][delta > 0 ? 1 : 0] +
          " · " +
          Math.round((current()?.draft.motion.dials[name] ?? (name === "pace" ? 1 : 0)) * 100) +
          "%",
        () => {
          const value = (current().draft.motion.dials[name] ?? (name === "pace" ? 1 : 0)) + delta * 0.1;
          edit({
            do: "dial",
            name,
            value: Math.max(name === "pace" ? 0.35 : 0, Math.min(name === "pace" ? 1.5 : 1, Math.round(value * 100) / 100)),
          });
        },
        () => !moving() || (!current().draft.rig.legs.length && name === "limp"),
      );
    }
  add(
    "moves",
    "Movements",
    () => {},
    () => !moving(),
    { kind: "line" },
  );
  for (const name of Object.keys(chrGestures) as ChrGesture[]) {
    add(
      "gesture-" + name,
      chrGestures[name],
      () => edit({ do: "gesture", name }),
      () => !moving() || choices?.icons[name] === undefined,
      { kind: "tile", on: () => current()?.draft.gesture === name, picture: tile(() => choices?.icons[name] ?? -1) },
    );
  }
  const noGesture = () => !moving() || !current()?.draft.gesture;
  add("when", "When?", () => {}, noGesture, { kind: "line" });
  for (const trigger of Object.keys(chrTimes) as ChrWhen[]) {
    add("when-" + trigger, chrTimes[trigger], () => edit({ do: "when", trigger }), noGesture, {
      on: () => current()?.draft.when === trigger,
    });
  }
  add(
    "play",
    () => chrGestures[current()?.draft.gesture ?? "nod"] + " now",
    () => {
      const result = company.run([{ do: "play", id: selected }], "local", people, false);
      if (!result.ok) c.say(result.error);
    },
    noGesture,
  );
  for (const key of ["size", "tempo", "hand"] as const) {
    add(
      "gesture-" + key,
      () =>
        key === "hand"
          ? "Other hand"
          : key === "size"
            ? current()?.draft.size === 1.5
              ? "Smaller"
              : "Bigger"
            : current()?.draft.tempo === 2
              ? "Slower"
              : "Faster",
      () => {
        const { gesture, hand = 0, size = 1, tempo = 1 } = current().draft;
        edit({
          do: "gesture",
          name: gesture!,
          hand: key === "hand" ? 1 - hand : hand,
          size: key === "size" ? (size === 1.5 ? 0.75 : size + 0.25) : size,
          tempo: key === "tempo" ? (tempo === 2 ? 0.75 : tempo + 0.25) : tempo,
        });
      },
      () => noGesture() || (key === "hand" && (current().draft.gesture !== "wave" || current().draft.rig.arms.length < 2)),
    );
  }
  add(
    "keep",
    "Put it in my world",
    () => {
      run({ do: "keep", id: selected });
    },
    () => !current()?.preview || !!current()?.question,
    { tone: "primary" },
  );
  add(
    "back",
    "Characters",
    () => {
      pending = undefined;
      pendingEdit = undefined;
      place = "home";
      selected = 0;
      refresh();
    },
    () => !picked(),
  );
  add(
    "remove",
    "Remove",
    () => {
      pending = undefined;
      pendingEdit = undefined;
      place = "home";
      run({ do: "remove", id: selected });
    },
    () => !picked(),
  );
  add(
    "undo",
    "Undo",
    () => {
      pending = undefined;
      pendingEdit = undefined;
      if (!company.undo()) c.say("Nothing to undo.");
      if (!current()) {
        selected = 0;
        place = "home";
      } else if (!selectedJoint()) joint = 0;
      refresh();
    },
    () => false,
  );
  for (let i = 0; i < 24; i++)
    add(
      "select-" + i,
      () => chrTitle(company.members[i]?.name ?? "") + " · " + chrModes[company.members[i]?.mode ?? "stay"],
      () => {
        pending = undefined;
        place = "home";
        pendingEdit = undefined;
        scopeFor = 0;
        selected = company.members[i].id;
        joint = 0;
        front = false;
        move = false;
        refresh();
      },
      () => picked() || !company.members[i],
    );
  const marker = new T.Mesh(
    new T.OctahedronGeometry(0.035),
    new T.MeshBasicMaterial({ color: 0xffec64, depthTest: false, transparent: true }),
  );
  marker.renderOrder = 10;
  marker.visible = false;
  parent.add(marker);
  function update(dt: number) {
    if (world !== forge?.reviewWorld()) {
      closeHands();
      strip?.dispose();
      strip = undefined;
      shownDraft = undefined;
      choices = undefined;
      picture = undefined;
      pictured = undefined;
      tiles.clear();
      world = forge?.reviewWorld();
      pending = undefined;
      place = "home";
      shaping = linked = 0;
      pendingEdit = undefined;
      company.clear();
      selected = 0;
      desk.hidden = true;
    }
    visitor();
    if ((xr() || kit.editorCovered?.()) && !desk.hidden) {
      closeHands();
      desk.hidden = true;
    }
    const now = performance.now();
    if (renderer && now - requested < 350 && now - last > 115 && (!(moving() ? strip : cards) || c.theme.motion)) {
      last = now;
      if (moving() && choices) (strip ??= new ChrCards(renderer, choices.list, 4)).next();
      else if (!picked()) (cards ??= new ChrCards(renderer)).next();
      if (!desk.hidden) repaint();
      else {
        revision++;
        c.add();
      }
    }
    const pictures = !!forge?.farPictures;
    if (company.version !== version) {
      if (company.actors.length) {
        cast = cast ? cast.rebuild(company.actors, pictures) : new ChrCast(company.actors.length, company.actors, pictures);
        cast.batch.wear(forge?.blockout?.coatings?.fine);
        cast.batch.group.visible = visible;
        parent.add(cast.batch.group);
      } else {
        cast?.dispose();
        cast = undefined;
      }
      version = company.version;
      debt = chrStep;
    }
    if (!cast) {
      marker.visible = false;
      return;
    }
    cast.setPictures(pictures);
    const preview = indexOf(trying);
    if (preview >= 0) {
      const binding = cast.batch.bindings[preview];
      binding.frame = company.members[preview].preview
        ? base.multiplyMatrices(inverse.copy(parent.matrixWorld).invert(), previewAt)
        : undefined;
    }
    debt = Math.min(debt + dt, chrStep * 4);
    while (debt >= chrStep) {
      company.advance(people);
      cast.frame(eye, false, debt - chrStep < chrStep);
      debt -= chrStep;
    }
    if (cast.needsDisplay) cast.frame(eye, true);
    const i = indexOf(selected);
    if(visible && forge?.blockout.water?.ripples)for(const [index,actor] of company.actors.entries()){
      if(company.members[index].preview)continue;
      const {x,y,z}=actor.root;
      forge.blockout.water.ripples.body(actor,x,y,z,.3,1.5,32);
    }
    marker.visible = i >= 0 && (checking() || joints()) && (!desk.hidden || (xr() && now - wristSeen < 200));
    if (marker.visible) {
      const p = company.actors[i].pose;
      marker.position.copy(p.joints[checking() ? p.rig.legs[0].first + 1 : joint].at);
      const frame = cast.batch.bindings[i].frame;
      if (frame) marker.position.applyMatrix4(frame);
      marker.scale.setScalar(frame ? frame.getMaxScaleOnAxis() : 1);
    }
  }
  let version = -1;
  function dispose() {
    closeHands();
    desk.remove();
    cards?.dispose();
    strip?.dispose();
    cast?.dispose();
    marker.removeFromParent();
    marker.geometry.dispose();
    marker.material.dispose();
  }
  addEventListener("pagehide", (e) => {
    if (!e.persisted) dispose();
  });
  return {
    company,
    people,
    show,
    open,
    update,
    get opened() {
      return !desk.hidden;
    },
    visible(on: boolean) {
      visible = on;
      if (cast) cast.batch.group.visible = on;
    },
  };
}
