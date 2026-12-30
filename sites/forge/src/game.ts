import { gameKey, gameKeys } from "./input-map.js";
import { goalBook, goalScope } from "./goal-book.js";
import { limit as ruleLimit } from "./play-rules.js";
import { journal, type Progress } from "./journal.js";
import type { Door } from "./doors.js";
import { spawnRanger } from "./ranger-actor.js";
import { RangerRadio } from "./ranger.js";
import { stationLines } from "./ranger.js";
import { radioFor } from "./ranger-radio.js";
import { createGameHud, type GameButton } from "nswp-sdk/three";
import {
  displayed,
  gauge,
  type UiAction,
  type GameRole,
  type GameLayout,
  type GameView,
  type GameRow,
} from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { Expedition } from "./dive.js";
import { previewFor } from "./hud-tools.js";

// The projection belongs to this visit. Never put it in the scene or its co-op patch.
export function gameInterface(kit: WorldKit, f: Forge, level?: Door, tour = false) {
  // Keep transient messages in the free canvas column, clear of the rail,
  // properties and bottom meter. Leave the arch's inline status alone.
  const notices=document.querySelector("nswp-hud")?.shadowRoot;
  let playNotices = false;
  if(notices){
    const rule=document.createElement("style");
    rule.textContent=`
      :host(:not([data-forge-play])) .says:not(.sheet>*) .say[title="Playing: your controls are behind the mark."]{display:none}
      /* While characters talk, a tip waits until they are done (story-tips.ts). */
      :host([data-forge-talking]) .say:is([title="Playing: your controls are behind the mark."],[title^="Look at your wrist, as at a watch"]){display:none!important}
      /* Worlds fills the canvas. Save feedback is already in the sheet.
         Keep the console's own inline messages when it takes over. */
      :host([data-forge-worlds]) .says:not(.sheet>*){display:none}

      @media(min-width:941px){
        :host(:not([data-bar])) .says:not(.sheet>*){
          left:calc(50% - 65px);transform:translateX(-50%);right:auto;
          max-width:min(360px,calc(100vw - 530px));bottom:72px;
        }
        :host([data-forge-expanded]:not([data-bar])) .says:not(.sheet>*){
          left:calc(50% + 72px);max-width:calc(100vw - 192px);bottom:12px!important;
          max-height:22dvh;overflow-y:auto;pointer-events:auto;
        }
      }
      /* A phone or a small window with a panel of the Forge open: below it where it is upright, beside it where it lies down.
         One note at a time. A panel that fills the screen has them on its preview (full-panel.ts), or makes room at its foot. */
      @media(max-width:940px){
        :host([data-forge-panel]:not([data-bar])) .says:not(.sheet>*){bottom:max(12px,env(safe-area-inset-bottom))}
        :host([data-forge-panel]) .says:not(.sheet>*) .say:not(:last-child){display:none}
      }
      @media(min-width:621px) and (max-width:940px){
        :host([data-forge-panel]:not([data-bar])) .says:not(.sheet>*){max-width:max(110px,calc(100vw - 510px))}
      }
      :host([data-forge-lower]:not([data-bar],[data-forge-panel])) .says:not(.sheet>*){bottom:max(72px,var(--forge-lower))}
      :host([data-forge-building]:not([data-bar])) .says:not(.sheet>*){bottom:calc(42dvh + 60px)}
      @media(max-width:940px){
        :host([data-forge-building]:not([data-bar])) .says:not(.sheet>*){bottom:calc(48dvh + 18px)}
      }
      /* Build's strip at a desk already says where they stand. */
      @media(min-width:941px){
        :host([data-forge-lower=strip][data-forge-building]:not([data-bar])) .says:not(.sheet>*){bottom:var(--forge-lower)}
      }
      /* In play: the notes stand in the middle, never on the game's buttons, and the newest is always whole. */
      :host([data-forge-play]:not([data-bar])) .says:not(.sheet>*){
        left:50%;right:auto;transform:translateX(-50%);max-width:min(440px,calc(100vw - 156px));
      }
      /* A desk: two at most, below the prompt to use something, in the half beside the game's buttons. */
      @media(min-width:941px) and (min-height:501px){
        :host([data-forge-play]:not([data-bar])) .says:not(.sheet>*){left:50%;transform:none;max-width:min(440px,calc(50vw - 160px));bottom:56px!important}
        :host([data-forge-play]:not([data-bar])) .says:not(.sheet>*) .say:nth-last-child(n+3){display:none}
      }
      /* A phone: one. Lying down the kit puts it above the game's buttons (no !important here, or it can't). */
      @media(max-width:940px),(max-height:500px){
        :host([data-forge-play]:not([data-bar])) .says:not(.sheet>*){bottom:max(6px,env(safe-area-inset-bottom))}
        :host([data-forge-play]:not([data-bar])) .says:not(.sheet>*) .say:not(:last-child){display:none}
      }
      /* Upright it stands under them, where there is room. */
      @media(max-width:940px) and (orientation:portrait){
        :host([data-forge-play]:not([data-bar])) .says:not(.sheet>*){bottom:max(6px,env(safe-area-inset-bottom))!important}
      }`;
    notices.append(rule);
  }
  const c = kit.controls,
    b = f.blockout,
    signals = f.displays.signals;
  const editor = previewFor(f);
  const radio = radioFor(kit, f);
  let npc: ReturnType<typeof spawnRanger>;
  f.displays.talking = () => !!npc?.open;
  let filledHere = false;
  let ranger = new RangerRadio(),
    approachClock = 0;
  let hud: ReturnType<typeof createGameHud> | undefined, layout: GameLayout | undefined;
  let actor: Expedition | undefined,
    playing = false,
    preview = false,
    registered = false,
    attached = false;
  let current = "",
    clock = 0,
    x = 0,
    z = 0,
    travel = 0,
    last = "",
    zoom = 1;
  let bagDirty = true,
    bagClock = 0,
    bag: { id: string; label: string; selected: boolean }[] = [];
  const allowed = () => b.state.visitors?.items !== "none" && kit.gameItems?.() !== false;
  // Use the same health for the HUD and Director, including portable-item damage.
  function healthPercent(health: ReturnType<NonNullable<WorldKit["gameHealth"]>>) {
    const game = health && health.full > 0 ? 100 * health.value / health.full : 100;
    return Math.min(game, actor?.health ?? 100);
  }
  const view: GameView = {
    get diving() {
      return b.water.submerged;
    },
    signal: (n) => signals.active(n),
    read(value, n) {
      if (value === "signal") return { current: signals.active(n) ? 100 : 0, maximum: 100 };
      if (value === "health") {
        const h = kit.gameHealth?.();
        if (h || (actor && (f.fx.hazards || b.state.dive || signals.rules))) {
          const full = h?.full ?? 100;
          return { current: healthPercent(h) * full / 100, maximum: full };
        }
      }
      return actor?.read(value, !!b.state.dive);
    },
  };
  let stations: NonNullable<typeof b.state.signs> = [],
    session = -1,
    playSession = -1,
    near = false;
  const stationList = () => stations;
  const readings = new Map<GameRole, ReturnType<typeof gauge>>();
  function station(id?: string) {
    return stationList().find((p) => {
      if (id && id !== p.id) return false;
      const floor = p.soil ? b.soil?.(p.x, p.z) : 0;
      return (
        floor != null &&
        Math.hypot(
          kit.head.x - p.x / 1000,
          kit.head.z - p.z / 1000,
          kit.head.y + f.groundOffset - (p.y + floor) / 1000,
        ) <= 3
      );
    })?.id;
  }
  function gameOwnsInput() {
    return f.playing && !!actor && (!covered() || c.menuOf === "world");
  }
  function refill(id?: string) {
    if (!gameOwnsInput() || !actor || !b.state.dive) return;
    const nearby = station(id);
    const result = actor.request(
      { id: crypto.randomUUID(), recipe: "air-refill", station: nearby ?? "", revision: actor.revision },
      nearby,
    );
    const profile = b.state.ranger;
    if (result.ok) {
      if (nearby === profile?.actor?.station) filledHere = true;
      signals.rules?.refill();
    } else {
      signals.refused(b.state.dive, id ?? "Refill", !nearby ? "OUT OF REACH" :
        actor.diving ? "SURFACE FIRST" : actor.air >= 100 ? "TANK FULL" :
        actor.filters < 1 ? "NO FILTERS" : "REFILL REFUSED");
    }
    const reply = ranger.refill(result.ok,profile,!nearby?"far":actor.diving?"submerged":
      actor.air>=100?"full":actor.filters<1?"empty":undefined);
    if (profile) radio.say(profile, reply ?? result.message.replace("3 m", "three meters"));
    else c.say(result.message);
    c.add();
  }
  const covered = () => !!kit.editingBlocked?.() || (!f.inXR && !!kit.editorCovered?.());
  const live = (id: GameRole) =>
    !!(attached && f.playing && layout?.pieces.some((p) => p.id === id && displayed(p, view)));
  const title = (id: GameRole) => layout?.pieces.find((p) => p.id === id)?.label ?? id;
  const rows = () => layout?.pieces.find((p) => p.id === "menu")?.rows;
  function locked(row: GameRow) {
    return (
      row.action === "signal" && !!npc && !npc.accepted && !!row.channel && row.channel === b.state.ranger?.actor?.trail
    );
  }
  function choose(row: GameRow) {
    if (!gameOwnsInput() || locked(row)) return;
    switch (row.action) {
      case "refill":
        refill();
        break;
      case "signal":
        if (row.channel) signals.toggleFromMenu(row.channel);
        break;
      default:
        if (live(row.action)) current = row.action;
        else c.say("This page is unavailable.");
    }
  }
  function bagItems() {
    if (!allowed()) return [];
    return (c.view().sections.find((s) => s.id === "bag")?.items ?? [])
      .filter((r) => r.kind === "tile" && r.mark === "bag" && !r.faint && r.on !== null)
      .map((r) => ({ id: r.id, label: r.short || r.label, selected: /, (in your hand|on your head)/.test(r.label.slice(r.short?.length??0)) }));
  }
  function select(item: (typeof bag)[number]) {
    if (!gameOwnsInput() || !allowed() || !(live("inventory") || live("toolbar"))) return;
    if (!bagItems().some((p) => p.id === item.id && p.label === item.label)) return;
    // The real Bag action already equips or stows the item, including
    // the explicit second press for scripts. Leave the portal closed.
    c.run(item.id);
    bagDirty=true;
  }
  let page = 0;
  function open(id: GameRole) {
    if (covered() || !live(id)) return;
    current = id === "toolbar" ? "" : id;
    page = 0;
    c.signal("show:game");
  }
  const supplies = () =>
    actor && b.state.dive ? "Tank " + Math.round(actor.air) + "% · " + actor.filters + " filters" : "";
  const onPage = (id: GameRole) => current === id && live(id);
  // A verified visit owns the checkpoint. Explore never opens a save slot.
  const trail = b.state.ranger?.actor?.trail;
  // Only restore a dedicated display channel. A personal save cannot set
  // levels on shared machinery, zones or an interactive panel.
  const privateMarker =
    trail &&
    !b.state.rules?.some(r => r.when === "objective" && [r.input, r.require, r.channel].includes(trail)) &&
    !b.state.effects?.length &&
    !b.state.models?.some((m) => m.poses.some((p) => p.track)) &&
    !b.state.zones?.some((z) => z.channel === trail) &&
    !b.state.signs?.some((s) => s.channel === trail && s.action !== "none")
      ? 1 << (trail - 1)
      : 0;
  const permitted = b.state.rules?.reduce((bits, r, i) => (r.once && r.when !== "objective" ? bits | (1 << i) : bits), 0) ?? 0;
  function readProgress(): Progress | undefined {
    if (
      !actor ||
      !f.published ||
      !level ||
      f.root !== level.root ||
      !npc?.closeBy() ||
      npc.open ||
      !onPage("menu") ||
      f.transitioning ||
      b.water.submerged ||
      !station(b.state.ranger?.actor?.station)
    )
      return;
    return {
      air: Math.round(actor.air * 100),
      filters: actor.filters,
      filled: filledHere,
      marked: npc.accepted,
      greeted: ranger.greeted,
      warned: ranger.warned,
      visible: !!(privateMarker && npc.accepted && signals.steady(trail!)),
      done: signals.rules?.completed ?? 0,
    };
  }
  function resume(p: Progress, newPlayer = false) {
    if (!actor || !npc) return;
    radio.stop();
    // Keep the player’s position, health and stamina. This is a supply and story checkpoint.
    actor.restoreTank(p.air / 100, p.filters);
    ranger.warned = p.warned;
    ranger.greeted = p.greeted;
    filledHere = p.filled;
    npc.restore(p.marked);
    signals.rules?.resume(p.done, p.greeted, actor.air, newPlayer);
    if (privateMarker) signals.reconcile(p.visible ? privateMarker : 0, privateMarker);
    clock = 1;
  }
  const log =
    level && b.state.dive && b.state.ranger?.actor
      ? journal(
          level,
          readProgress,
          resume,
          permitted,
          !!trail,
          () => c.add(),
          () =>
            resume(
              {
                air: 10000,
                filters: 3,
                filled: false,
                marked: false,
                visible: false,
                greeted: false,
                warned: false,
                done: 0,
              },
              true,
            ),
        )
      : undefined;
  let goals: ReturnType<typeof goalBook> | undefined;
  const runRoom = () => f.playing && !f.transitioning ? f.mechanics.objectives : undefined;
  const goalsPage = () => !!goals && onPage("menu") && !!runRoom();
  function register() {
    if (registered) return;
    registered = true;
    c.onSignal((name) => {
      if (name === "menuClose") {
        current = "";
        page = 0;
      }
    });
    c.subscribe(() => {
      bagDirty = true;
    });
    c.addSection({
      id: "game",
      label: "Game",
      icon: "play",
      note: () => (attached && current ? title(current as GameRole) : ""),
    });
    const actions: UiAction[] = [];
    function row(id: string, label: () => string, show: () => boolean, act: () => void, other: Partial<UiAction> = {}) {
      actions.push({
        id: "game-" + id,
        section: "game",
        label,
        hidden: () => !attached || !show(),
        act: () => {
          if (gameOwnsInput() && show()) act();
        },
        ...other,
      });
    }
    row(
      "back",
      () => "‹ Game",
      () => !!current,
      () => {
        current = "";
        page = 0;
      },
    );
    for (const id of ["health", "stamina", "other"] as const) {
      const sample = () => {
        return readings.get(id);
      };
      row(
        id,
        () => title(id) + " · " + (sample()?.low ? "Low " : "") + (sample()?.text ?? ""),
        () => !current && !!sample(),
        () => {},
        { kind: "line" },
      );
    }
    for (const id of ["menu", "inventory", "map", "craft"] as const)
      row(
        id,
        () => title(id),
        () => !current && live(id),
        () => {
          current = id;
          page = 0;
        },
      );
    // Actions are registered only once. Resolve cards from the current
    // recipe after an edit, undo or a change of worlds.
    for (let i = 0; i < ruleLimit; i++) {
      const card = () => b.state.rules?.[i];
      row("objective-" + i, () => {
        const r = card();
        if (!r || r.when !== "objective") return "";
        if (signals.steady(r.channel)) return "✓ " + r.title + " · Complete";
        if ((goals?.review?.bits ?? 0) & (1 << (r.channel - 1))) return "+ " + r.title + " · Restore";
        const two = r.require && r.require !== r.input;
        const progress = Number(signals.steady(r.input!)) + Number(!!two && signals.steady(r.require!));
        return r.title + " · " + progress + (two ? "/2" : "/1");
      }, () => onPage("menu") && card()?.when === "objective", () => {}, { kind: "line" });
    }
    const idle = () => goalsPage() && !goals!.busy && !goals!.review && !runRoom()?.offering;
    row("goals-save", () => "Save completed goals · " + (goals?.signed ? "BitLogin" : "Device"),
      () => idle() && !!runRoom()?.completedGoals, () => void goals?.run(true));
    row("goals-review", () => "Review saved goals", idle, () => void goals?.run(false));
    row("goals-suggestion", () => "Review teammate’s goals",
      () => idle() && !!runRoom()?.suggestedGoals, () => goals?.preview());
    row("goals-info", () => {
      if (goals?.review) return goals.review.peer ? "Teammate’s offer · Add marked goals for everyone?" :
        runRoom()?.following ? "Offer marked goals in this room?" : "Add marked goals for everyone?";
      if (runRoom()?.offering) return "Waiting for host · 30 second offer";
      return goals?.notice ?? "";
    }, () => goalsPage() && !!(goals?.notice || goals?.review || runRoom()?.offering), () => {}, { kind: "line" });
    row("goals-apply", () => runRoom()?.following ? "Offer to host" : "Restore room goals",
      () => goalsPage() && !!goals?.review, () => goals?.accept());
    row("goals-cancel", () => runRoom()?.offering ? "Withdraw offer" : "Cancel",
      () => goalsPage() && !!(goals?.review || runRoom()?.offering), () => goals?.cancel());
    row(
      "talk",
      () => "Talk to " + b.state.ranger?.actor?.name,
      () => onPage("menu") && !!npc?.closeBy(),
      () => {
        kit.closeEditor?.();
        npc?.start();
      },
    );
    for (let i = 0; i < 8; i++)
      row(
        "choice-" + i,
        () => rows()?.[i]?.label ?? "",
        () => onPage("menu") && !!rows()?.[i] && !locked(rows()![i]),
        () => choose(rows()![i]),
      );
    row(
      "stock",
      supplies,
      () => !!b.state.dive && (onPage("inventory") || onPage("craft") || onPage("menu")),
      () => {},
      { kind: "line" },
    );
    row(
      "recipe",
      () => (!b.state.dive ? "Diving disabled" : actor?.reason(near) || "Refill tank · 1 filter"),
      () => onPage("craft"),
      () => refill(),
      { tone: "primary" },
    );
    if (log) {
      const stationMenu = () => onPage("menu") && !!npc?.closeBy() && !!station(b.state.ranger?.actor?.station);
      row(
        "save",
        () => (log.signed ? "Save progress · BitLogin" : "Save progress · Device"),
        () => stationMenu() && !log.busy,
        () => void log.run(true),
      );
      row(
        "resume",
        () => "Resume saved progress",
        () => stationMenu() && !log.busy,
        () => void log.run(false),
      );
      row(
        "progress",
        () => log.status,
        () => stationMenu() && !!log.status,
        () => {},
        { kind: "line" },
      );
    }
    const showItems = () => onPage("inventory") || (!current && live("toolbar"));
    row(
      "empty",
      () => (allowed() ? "No eligible Bag items" : "Items disabled here"),
      () => showItems() && !bag.length,
      () => {},
      { kind: "line" },
    );
    for (let i = 0; i < 5; i++) {
      const item = () => bag[page * 5 + i];
      row(
        "item-" + i,
        () => item()?.label ?? "",
        () => showItems() && allowed() && !!item(),
        () => select(item()),
        { on: () => !!item()?.selected },
      );
    }
    row(
      "more",
      () => "Next items · " + (page + 1) + " / " + Math.ceil(bag.length / 5),
      () => showItems() && bag.length > 5,
      () => {
        page = (page + 1) % Math.ceil(bag.length / 5);
      },
    );
    row(
      "bag",
      () => "Review in BitPortal Bag",
      () => showItems() && allowed(),
      () => c.signal("show:bag"),
    );
    row(
      "north",
      () => "North ↑ · You " + Math.round(kit.head.x) + " m east, " + Math.round(-kit.head.z) + " m north",
      () => onPage("map"),
      () => {},
      { kind: "line" },
    );
    row(
      "chart",
      () => "Centered on you · " + zoom + "×",
      () => onPage("map"),
      () => {
        zoom = zoom === 4 ? 1 : zoom * 2;
      },
      { kind: "tile", picture: map },
    );
    for (let i = 0; i < 16; i++)
      row(
        "station-" + i,
        () => {
          const p = stationList()[i];
          if (!p) return "";
          const dx = p.x / 1000 - kit.head.x,
            dz = p.z / 1000 - kit.head.z;
          return (
            "Air station · " +
            Math.round(Math.hypot(dx, dz)) +
            " m " +
            ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][(8 + Math.round((Math.atan2(dx, -dz) * 4) / Math.PI)) % 8]
          );
        },
        () => onPage("map") && !!stationList()[i],
        () => {},
        { kind: "line" },
      );
    c.add(...actions);
  }
  let canvas: HTMLCanvasElement | undefined;
  let chartKey = "";
  function map() {
    const key = [f.gameSession, zoom, Math.round(kit.head.x * 3 * zoom), Math.round(kit.head.z * 3 * zoom)].join("/");
    if (canvas && chartKey === key) return canvas;
    chartKey = key;
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#142f2a";
    g.fillRect(0, 0, 192, 192);
    function dot(dx: number, dz: number, r: number, color: string) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(96 + (dx - kit.head.x) * 3 * zoom, 96 + (dz - kit.head.z) * 3 * zoom, r, 0, Math.PI * 2);
      g.fill();
    }
    for (const m of b.state.marks ?? [])
      if (m.kind === "pond" || m.kind === "forest" || m.kind === "river") {
        for (const [a, d] of m.points)
          dot(a / 1000, d / 1000, (m.radius / 1000) * 3 * zoom, m.kind === "forest" ? "#295842" : "#367699");
      }
    dot(kit.head.x, kit.head.z, 6, "white");
    for (const p of stationList()) dot(p.x / 1000, p.z / 1000, 5, "#ffbf60");
    return canvas;
  }
  function shortcuts(e:KeyboardEvent){
    if (!attached || !playing || preview || f.inXR || e.repeat || e.isComposing || e.defaultPrevented ||
        e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || covered() || npc?.open || f.transitioning ||
        e.composedPath().some(el=>el instanceof HTMLElement &&
          (el.isContentEditable || el.matches("input,textarea,select,[role=textbox]")))) return;
    const key=e.key.toUpperCase();
    const role=(Object.keys(gameKeys) as (keyof typeof gameKeys)[]).find(id=>gameKey(id)===key);
    const slot=/^[1-9]$/.test(key) ? Number(key)-1 : -1;
    if(role ? !live(role) : !(slot>=0 && live("toolbar") && allowed() && bag[slot]))return;
    const controls=c.view();
    if(controls.keys.menu===e.key || controls.keys.chat===e.key ||
       (slot>=0 && controls.keys.hotbar && controls.presence==="full"))return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(role)open(role);
    else select(bag[slot]);
  }
  function setWorld(on: boolean) {
    if (attached === on) return;
    if (on) {
      register();
      window.addEventListener("keydown",shortcuts,true);
    } else window.removeEventListener("keydown",shortcuts,true);
    attached = on;
    c.worldMenu(
      tour ? { name: "Worlds", icon: "list", tabs: on ? ["my-worlds", "game"] : ["my-worlds"] } :
      f.published
        ? on
          ? { name: "Game", icon: "play", deskArch: true, tabs: ["game"] }
          : null
        : { name: "Forge", icon: "raise", deskArch: true, tabs: on ? ["game", "forge", "my-worlds"] : ["forge", "world-settings", "my-worlds", "forge-sculpt-test"] },
    );
    if (f.published) c.setPlaying(tour || on);
    current = "";
    last = "";
    page = 0;
    bag = [];
    bagDirty = true;
    c.add();
  }
  let listening = false;
  function watch() {
    if (listening) return;
    listening = true;
    signals.onSignal((s) => {
      if (s.action === "start" && s.channel === b.state.dive && f.playing) refill(s.source);
      clock = 1;
    });
  }
  return (dt: number) => {
    radio.update();
    editor?.update();
    const s = b.state,
      active = f.playing,
      drawPreview = !active && !editor?.composing && f.panel === "hud" && (f.hudInspect || (f.inXR && !!editor?.wrist));
    const next = (active || drawPreview) && s.game?.pieces.length ? s.game : undefined;
    // Plain Explore also has interaction prompts even without a custom HUD.
    if (playNotices !== active) {
      playNotices = active;
      notices?.host.toggleAttribute("data-forge-play", active);
    }
    const running = active && !!(s.dive || next || f.fx.hazards || s.rules);
    if (!running && !next && !hud && !actor) return;
    const position = kit.gamePosition?.() ?? kit.head;
    const replay = playSession !== f.displays.playSession;
    if (playing !== running || session !== f.gameSession || replay) {
      if (session !== f.gameSession || !running || replay) radio.reset();
      else radio.stop();
      npc?.dispose();
      npc = undefined;
      filledHere = false;
      ranger = new RangerRadio();
      session = f.gameSession;
      playSession = f.displays.playSession;
      goals?.dispose();
      goals = undefined;
      const root = f.root, visit = session, attempt = playSession;
      if (running && root && (!level || level.root === root) && s.rules?.some(r => r.when === "objective")) {
        const outputs = s.rules.reduce((bits, r) => r.when === "objective" ? bits | (1 << (r.channel - 1)) : bits, 0);
        goals = goalBook(goalScope(root, level), outputs,
          () => f.root === root && f.gameSession === visit && f.displays.playSession === attempt ? runRoom() : undefined, () => c.add());
      }
      actor = running ? new Expedition() : undefined;
      x = position.x;
      z = position.z;
      travel = 0;
      stations = s.signs?.filter((p) => p.action === "start" && p.channel === s.dive) ?? [];
      const link = s.ranger?.actor;
      const home = link && stations.find((p) => p.id === link.station);
      if (running && level?.npc !== false && s.ranger && link && home && s.visitors?.npc !== false) {
        npc = spawnRanger(
          kit,
          f,
          s.ranger,
          home,
          radio,
          ranger,
          () =>
            visit === f.gameSession && attempt === f.displays.playSession &&
            f.playing &&
            !f.transitioning &&
            !b.water.submerged &&
            b.state.visitors?.npc !== false,
          () => filledHere && !!station(home.id) && !covered(),
        );
      }
      near = false;
      current = "";
    }
    if (playing !== running || layout !== next || preview !== drawPreview || replay) {
      if (playing && running) stations = s.signs?.filter((p) => p.action === "start" && p.channel === s.dive) ?? [];
      chartKey = "";
      hud?.destroy();
      hud = undefined;
      layout = next;
      playing = running;
      preview = drawPreview;
      clock = 1;
      readings.clear();
      if (playing) watch();
      setWorld(playing && !!next);
      if (next) hud = createGameHud(next, preview ? editor?.move : undefined);
    }
    if (actor) {
      const moved = Math.hypot(position.x - x, position.z - z);
      x = position.x;
      z = position.z;
      travel = moved > 0.001 ? 0.16 : Math.max(0, travel - dt);
      const heat=f.transitioning||b.water.submerged?0:f.fx.heatRate;
      const before=actor.health;
      actor.advance(dt, !!s.dive && b.water.submerged, travel > 0, heat);
      if (heat && before>0 && (!actor.health||before===100)) c.say(!actor.health?"Health depleted · Leave the fire to recover":"Burning · Move away from fire");
      if (s.dive && !heat && before > 0 && !actor.health) c.say("Health depleted · Surface to recover");
      if (s.dive && s.ranger) {
        npc?.update(dt, covered());
        if (moved > 2.5) radio.stop();
        approachClock -= dt;
        if (ranger.low(actor.air, actor.diving)) radio.say(s.ranger, s.ranger.responses?.low??stationLines.low, "warning");
        else if (!ranger.greeted && approachClock <= 0 && !actor.diving && !covered() && b.wind.interacted && kit.audio.context.state === "running") {
          approachClock = 0.25;
          if (npc?.closeBy()) npc.greet();
          else if (!npc && ranger.approach(!!station())) radio.say(s.ranger, s.ranger.greeting);
        }
      }
      if (!f.transitioning) signals.rules?.sample(healthPercent(kit.gameHealth?.()), actor.air, ranger.greeted);
    }
    if (!hud || !layout) return;
    const busy = covered() || !!npc?.open;
    if (busy) {
      hud.hide();
      if (c.menuOf === "kit") current = "";
    }
    clock += dt;
    bagClock += dt;
    if (clock < 0.125) return;
    clock = 0;
    if (!preview && (live("inventory") || live("toolbar")) && bagDirty && bagClock > 0.4) {
      bagDirty = false;
      bagClock = 0;
      const items = bagItems();
      if (
        items.length !== bag.length ||
        items.some((p, i) => p.id !== bag[i].id || p.label !== bag[i].label || p.selected !== bag[i].selected)
      ) {
        bag = items;
        page = 0;
        c.add();
      }
    }
    if (attached && (!f.inXR || busy || kit.gameArm?.()?.visible))
      for (const p of layout.pieces) if (p.value) readings.set(p.id, gauge(p, view));
    if (busy) {
      if (attached && c.menuOf === "world") {
        near = current === "craft" && !!station();
        const key = [
          Math.round(actor!.air),
          actor!.filters,
          readings.get("health")?.text,
          Math.round(actor!.stamina),
          view.diving,
          current === "menu" && signals.rules?.roomState,
          goals && current === "menu" && runRoom()?.run,
          goals && current === "menu" && runRoom()?.suggestedGoals,
          goals && current === "menu" && runRoom()?.offering,
          current,
          near,
          npc?.closeBy(),
          npc?.accepted,
          log && current === "menu" && !!station(b.state.ranger?.actor?.station),
          ...layout.pieces.map((p) => view.signal(p.channel)),
        ].join(",");
        if (key !== last) {
          last = key;
          c.add();
        }
      }
      return;
    }
    const projection = preview && editor ? editor.view : view;
    const buttons: GameButton[] = [];
    const compact = !f.inXR && (innerWidth<900 || innerHeight<500);
    for (const p of layout.pieces) {
      if (p.value || !displayed(p, projection)) continue;
      if (!preview && !f.inXR && p.id==="toolbar" && bag.length && allowed()) {
        const count=compact?1:3;
        for (const [i,item] of bag.slice(0,count).entries())
          buttons.push({...item,key:gameKey("toolbar",i),press:()=>select(item)});
        if(bag.length<=count)continue;
      }
      buttons.push({id:p.id,label:p.label,key:preview?"":gameKey(p.id),
        press:()=>preview ? editor?.select(p.id) : open(p.id)});
    }
    hud.update(projection, buttons, f.inXR, kit.gameArm?.(), c.theme.scale);
  };
}
