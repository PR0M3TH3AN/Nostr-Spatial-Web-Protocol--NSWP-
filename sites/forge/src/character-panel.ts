import { entrance } from "./entities.js";
import * as T from "three";
import type { UiAction, WorldSheet, WorldButton } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Model } from "./studio-model.js";
import { decodeDraft } from "./studio-model.js";
import { chrNames, type ChrName } from "./character-examples.js";
import { ChrCards, chrKneePicture } from "./character-cards.js";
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
          item.kind === "line" || item.id === "chr-knee-picture"
            ? 1
            : item.kind === "tile" || item.id.startsWith("chr-mode-")
              ? 3
              : 2;
        if (previous !== columns || col >= columns) {
          if (col) y += lastHeight + 12;
          col = 0;
        }
        const step = 1068 / columns,
          h = item.id === "chr-knee-picture" ? 266 : item.kind === "tile" ? 221 : 74,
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
 :host{position:fixed;z-index:14;inset:12vh 16px auto auto;width:min(570px,93vw);max-height:80dvh;overflow:auto;overscroll-behavior:contain;color:#f6f5ee;background:#202527fa;border:1px solid #586064;border-radius:18px;padding:16px;font:500 15px/1.4 system-ui;box-sizing:border-box}
 :host([hidden]){display:none}header{display:flex;gap:12px;align-items:center;margin-bottom:12px}strong{font-size:21px}small{color:#c8d3d6;flex:1}
 main{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}
 button{grid-column:span 3;border:2px solid transparent;border-radius:12px;min-height:52px;background:#333c40;color:inherit;font:inherit;font-weight:600;cursor:pointer;overflow:hidden}
 button:hover,button:focus-visible{border-color:#b3f2dc}button[aria-pressed=true]{background:#21675a;border-color:#8aeacb}
 button.tile,button.mode{grid-column:span 2;padding:0 0 9px}button.mode{padding:6px} button[data-id=chr-knee-picture]{grid-column:1/-1;max-width:248px;justify-self:center}
 canvas{display:block;width:100%;height:auto;margin:0 auto 7px}p{grid-column:1/-1;font-size:17px;margin:6px}
 header button{padding:0 20px} @media(max-width:480px){:host{right:3vw;top:7vh;padding:10px}button.tile{grid-column:span 3}}
 `;
  const header = document.createElement("header"),
    main = document.createElement("main");
  const title = document.createElement("strong"),
    note = document.createElement("small"),
    done = document.createElement("button");
  title.textContent = "Characters";
  note.textContent = "This visit only";
  done.textContent = "Done";
  done.onclick = () => {
    desk.hidden = true;
  };
  header.append(title, note, done);
  root.append(style, header, main);
  document.body.append(desk);
  const tiles = new Map<HTMLCanvasElement, () => CanvasImageSource | null>();
  function refresh() {
    revision++;
    c.add();
    if (desk.hidden) return;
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
        canvas.width = canvas.height = 144;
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
  }
  function repaint() {
    for (const [canvas, get] of tiles) {
      const image = get();
      if (image) canvas.getContext("2d")!.drawImage(image, 0, 0, 144, 144);
    }
  }
  function open() {
    if (xr()) c.signal("show:" + chrSection);
    else {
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
  function put(name?: ChrName, model = studio()) {
    if (!name && !model) {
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
    for (let k = 0; k < 20; k++) {
      const angle = yaw + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.32;
      const dist = 2.6 + (k > 10 ? 0.7 : 0);
      const at = { x: x - dist * Math.sin(angle), y, z: z - dist * Math.cos(angle), yaw: angle };
      const result = company.run([name ? { do: "put", name, at } : { do: "bring", model: model!, at }], "local", people);
      if (result.ok) {
        forge?.closeStudio();
        selected = result.created[0];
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
      if (k === 19 || !result.error.startsWith("Choose a clear")) {
        c.say(result.error);
        return;
      }
    }
  }
  c.addSection({ id: chrSection, label: "Characters", workspace: () => chrWrist("chr-" + revision) });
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
    selected = 0;
    visitor();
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
      input.accept = ".json,application/json";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          if (file.size > 48000) throw Error();
          const m = decodeDraft(await file.text());
          if (openedIn === forge?.reviewWorld()) put(undefined, m);
        } catch {
          c.say("Choose a Studio model saved as JSON.");
        }
      };
      input.click();
    },
    () => picked() || xr(),
  );
  add(
    "title",
    () => {
      const m = current();
      if (pending) return chrTitle(m?.name ?? "") + " · " + chrModes[pending];
      return m?.question
        ? chrLabels[m.question]
        : m?.preview
          ? m.draft.rig.legs.length
            ? "Your model can walk."
            : "Your model can hover."
          : chrTitle(m?.name ?? "") + " · " + selected;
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
  function chooseScope(all: boolean) {
    const mode = pending;
    if (!mode) return;
    pending = undefined;
    scopeFor = all ? 0 : selected;
    const ids = all ? copies().map((m) => m.id) : [selected];
    run(...ids.map((id): ChrOrder => ({ do: "mode", id, mode })));
  }
  add(
    "only",
    "Only this one",
    () => chooseScope(false),
    () => !pending,
  );
  add(
    "all",
    () => {
      const n = copies().length;
      return n === 2 ? "Both" : "All " + (["three", "four", "five", "six"][n - 3] ?? n);
    },
    () => chooseScope(true),
    () => !pending,
  );
  for (const mode of Object.keys(chrModes) as ChrMode[])
    add(
      "mode-" + mode,
      chrModes[mode],
      () => {
        if (scopeFor !== selected && copies().length > 1) {
          pending = mode;
          refresh();
        } else run({ do: "mode", id: selected, mode });
      },
      () => !picked() || !!current()?.preview || !!pending,
      { on: () => current()?.mode === mode },
    );
  let shownLeg: HTMLCanvasElement | undefined, shownModel: Model | undefined;
  add(
    "knee-picture",
    "Knee",
    () => {
      move = true;
      refresh();
    },
    () => current()?.question !== "knee",
    {
      kind: "tile",
      picture() {
        const m = current();
        if (!m || !renderer) return null;
        if (shownModel !== m.draft.model) {
          shownLeg = chrKneePicture(renderer, company.actors[company.members.indexOf(m)]);
          shownModel = m.draft.model;
        }
        return shownLeg ?? null;
      },
    },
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
  for (const axis of ["y", "z"] as const)
    for (const sign of [-1, 1]) {
      add(
        "joint-" + axis + sign,
        (axis === "y" ? "Height" : "Forward") + (sign > 0 ? " +" : " −"),
        () => {
          const p = current()!.draft.rig.bones.find((b) => b.name === "knee0")!.rest;
          run({ do: "knee", id: selected, at: { ...p, [axis]: p[axis] + 0.01 * sign }, mirror });
        },
        () => !move || current()?.question !== "knee",
      );
    }
  add(
    "mirror",
    "Same on the other side",
    () => {
      mirror = !mirror;
      refresh();
    },
    () => !move || current()?.question !== "knee",
    { on: () => mirror },
  );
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
      run({ do: "remove", id: selected });
    },
    () => !picked(),
  );
  add(
    "undo",
    "Undo",
    () => {
      pending = undefined;
      if (!company.undo()) c.say("Nothing to undo.");
      if (!current()) selected = 0;
      refresh();
    },
    () => false,
  );
  for (let i = 0; i < 24; i++)
    add(
      "select-" + i,
      () => chrTitle(company.members[i]?.name ?? "") + " · " + (company.members[i]?.id ?? ""),
      () => {
        pending = undefined;
        scopeFor = 0;
        selected = company.members[i].id;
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
      world = forge?.reviewWorld();
      pending = undefined;
      company.clear();
      selected = 0;
      desk.hidden = true;
    }
    visitor();
    if ((xr() || kit.editorCovered?.()) && !desk.hidden) desk.hidden = true;
    const now = performance.now();
    if (renderer && now - requested < 350 && now - last > 115 && (!cards || c.theme.motion)) {
      last = now;
      (cards ??= new ChrCards(renderer)).next();
      if (!desk.hidden) repaint();
      else {
        revision++;
        c.add();
      }
    }
    if (company.version !== version) {
      cast?.dispose();
      cast = undefined;
      if (company.actors.length) {
        cast = new ChrCast(company.actors.length, company.actors);
        cast.batch.group.visible = visible;
        parent.add(cast.batch.group);
      }
      version = company.version;
      debt = chrStep;
    }
    if (!cast) {
      marker.visible = false;
      return;
    }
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
      cast.frame(eye);
      debt -= chrStep;
    }
    const i = indexOf(selected);
    marker.visible = i >= 0 && company.members[i].question === "knee" && (!desk.hidden || xr());
    if (marker.visible) {
      const p = company.actors[i].pose;
      marker.position.copy(p.joints[p.rig.legs[0].first + 1].at);
      const frame = cast.batch.bindings[i].frame;
      if (frame) marker.position.applyMatrix4(frame);
      marker.scale.setScalar(frame ? frame.getMaxScaleOnAxis() : 1);
    }
  }
  let version = -1;
  function dispose() {
    desk.remove();
    cards?.dispose();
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
