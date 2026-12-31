import { sameAgain } from "./held-choice.js";
import { ruleTools } from "./rule-tools.js";
import {inputRows} from "./input-tools.js";
import {
  corners,
  decodeGameLayout,
  gamePiece,
  gameRoles,
  gameActions,
  pigments,
  type GameLayout,
  type GamePiece,
  type GameRole,
  type GameView,
  type UiAction,
  type Controls,
} from "nswp-sdk/ui";
import type { Studio } from "./voxel/studio.js";
import type { Forge } from "./forge.js";
import { rangerTools } from "./ranger-tools.js";
import type { WorldKit } from "../../shared/world.js";
import { woodlandLayout } from "./dive.js";

type Preview = {
  view: GameView;
  move: (id: GameRole, slot: GamePiece["slot"]) => void;
  select: (id: GameRole) => void;
  wrist: boolean;
  readonly composing: boolean;
  review: (layout: GameLayout, maker: string, post: string) => void;
  reset: () => void;
  update: () => void;
};
const previews = new WeakMap<Forge, Preview>();
export const previewFor = (f: Forge) => previews.get(f);
const names = {
  health: "Health",
  stamina: "Stamina",
  other: "Custom meter",
  menu: "Menu",
  toolbar: "Item bar",
  inventory: "Inventory",
  craft: "Crafting",
  map: "Map",
};
const next = <T>(items: readonly T[], v: T) => items[(items.indexOf(v) + 1) % items.length];

export function hudTools(
  f: Forge,
  kit: WorldKit,
  add: (a: UiAction) => void,
  change: (fn: (s: Studio) => void) => Promise<void>,
) {
  const c: Controls = kit.controls;
  let chosen: GameRole | undefined,
    index = 0,
    sample = 20,
    wet = true,
    stock = 2;
  const savedKey = () => f.prefix + "game-layout-v1";
  const studio = () => f.blockout.state;
  const pieces = () => studio().game?.pieces ?? [];
  const piece = () => pieces().find((p) => p.id === chosen);
  const selected = () => !!piece();
  const row = () => piece()?.rows?.[index];
  function modify(fn: (p: GamePiece) => void) {
    return change((s) => {
      const p = s.game?.pieces.find((p) => p.id === chosen);
      if (p) fn(p);
    });
  }
  const preview: Preview = {
    view: {
      get diving() {
        return wet;
      },
      signal: () => wet,
      read(v) {
        return v === "filters" ? { current: stock, maximum: 3 } : { current: sample, maximum: 100 };
      },
    },
    select(id) {
      cards.reset();
      chosen = id;
      index = 0;
      c.add();
    },
    move(id, slot) {
      preview.select(id);
      if (piece()?.slot !== slot)
        void modify((p) => {
          p.slot = slot;
        });
    },
    wrist: false,
    get composing(): boolean { return radio.show() || cards.open(); },
    review(layout, maker, post) {
      preview.reset();
      review(JSON.stringify(layout));
      source = "From " + maker.slice(0, 12) + " · post " + post.slice(0, 12);
      c.add();
    },
    update: () => radio.update(),
    reset() {
      pending = undefined;
      source = "";
      radio.exit();
      cards.reset();
      chosen = undefined;
      index = 0;
      preview.wrist = false;
    },
  };
  previews.set(f, preview);
  let pending: GameLayout | undefined,
    source = "";
  function review(text?: string) {
    pending = undefined;
    source = "";
    try {
      if (!text || text.length > 8192) throw Error();
      const parsed = decodeGameLayout(JSON.parse(text));
      if (!parsed.pieces.length) throw Error();
      pending = parsed;
    } catch {
      c.say("Choose a valid game layout of up to 8 KB.");
    }
  }
  function control(
    id: string,
    label: UiAction["label"],
    act: UiAction["act"],
    when: () => boolean = () => true,
    options: Partial<UiAction> = {},
  ) {
    add({ id: "fg-hud-" + id, label, act, hidden: () => cards.open() || radio.show() || !when(), ...options });
  }
  const cards = ruleTools(studio, f.displays.signals.trace, add, change, () => c.add(), () => !radio.show() && !selected() && !pending);
  f.openRule=i=>{preview.reset();cards.select(i);};
  f.openCards.push(cards.follow, (own) => {
    const id = chosen, was = piece()?.rows, at = index;
    return () => {
      if (!was || chosen !== id) return;
      index = sameAgain(was, piece()?.rows, at, own);
      if (index !== at) c.add();
    };
  });
  const overview = (): boolean => !cards.open() && !selected() && !pending;
  const radio = rangerTools(kit, f, add, change, overview);
  for (const row of inputRows(f,true,()=>radio.show() || !overview())) add(row);
  const detail = () => selected() && !pending;
  const meter = () => detail() && !!piece()?.value;
  const menu = () => detail() && chosen === "menu";
  const hasRow = () => menu() && !!row();
  control(
    "back",
    () => "‹ All pieces    /    " + (chosen ? names[chosen] : "Layout"),
    () => {
      chosen = undefined;
      pending = undefined;
    },
    () => !overview(),
  );
  control(
    "preview",
    () => "Sample · " + sample + "% · " + (wet ? "underwater" : "surface"),
    (n) => {
      sample =
        n !== undefined && Number.isInteger(+n) && +n >= 0 && +n <= 100
          ? +n
          : next([100, 75, 50, 25, 20, 10, 0], sample);
    },
    () => !pending,
    { kind: "slider", slider: { value: () => sample, max: () => 100, text: () => sample + "%" } },
  );
  control(
    "wet",
    () => (wet ? "Surface in preview" : "Dive in preview"),
    () => {
      wet = !wet;
    },
    () => !pending,
  );
  control(
    "wrist",
    () => "Wrist preview · " + (preview.wrist ? "on" : "off"),
    () => {
      preview.wrist = !preview.wrist;
      c.say("Close the console to see the sample on your wrist.");
    },
    () => f.inXR && !pending,
  );
  control(
    "demo",
    "Use Woodland layout",
    () =>
      change((s) => {
        s.game = woodlandLayout();
      }),
    () => overview() && !pieces().length,
    { tone: "primary" },
  );
  control(
    "dive",
    () => (studio().dive ? "Diving · station channel " + studio().dive : "Enable diving rule"),
    () =>
      change((s) => {
        if (s.dive) delete s.dive;
        else s.dive = 1;
      }),
    overview,
    { on: () => !!studio().dive },
  );
  control(
    "channel",
    "Next station channel",
    () =>
      change((s) => {
        s.dive = (s.dive! % 16) + 1;
      }),
    () => overview() && !!studio().dive,
  );
  control(
    "missing",
    () =>
      studio().dive
        ? "Add a Start sign on channel " + studio().dive + " for refills."
        : "Enable diving for oxygen, filters and refills.",
    () => {},
    () =>
      overview() &&
      (studio().dive
        ? !studio().signs?.some((p) => p.action === "start" && p.channel === studio().dive)
        : pieces().some((p) => p.id === "craft" || p.value === "oxygen" || p.value === "filters")),
    { kind: "line" },
  );
  for (const id of gameRoles) {
    const find = () => pieces().find((p) => p.id === id);
    control(
      id,
      () =>
        find()
          ? names[id] + "   ·   " + (find()!.label === names[id] ? find()!.slot : find()!.label)
          : "＋  " + names[id],
      async () => {
        if (!find())
          await change((s) => {
            s.game ??= { schema: "game-layout/1", pieces: [] };
            s.game.pieces.push(gamePiece(id));
          });
        preview.select(id);
      },
      overview,
      { on: () => !!find() },
    );
  }
  control(
    "name",
    () => "Label · " + piece()?.label,
    (text) =>
      modify((p) => {
        p.label = text?.trim() ?? "";
      }),
    detail,
    { kind: "field", holds: () => piece()?.label ?? "" },
  );
  control(
    "slot",
    () => "Position · " + piece()?.slot,
    () =>
      modify((p) => {
        p.slot = next(corners, p.slot);
      }),
    detail,
  );
  control(
    "style",
    () => "Color · " + piece()?.style,
    () =>
      modify((p) => {
        p.style = next(Object.keys(pigments) as GamePiece["style"][], p.style);
      }),
    detail,
  );
  control(
    "size",
    () => "Size · " + piece()?.size,
    () =>
      modify((p) => {
        p.size = next(["regular", "large", "small"] as const, p.size);
      }),
    detail,
  );
  control(
    "when",
    () => "Show · " + piece()?.show,
    () =>
      modify((p) => {
        p.show = next(["always", "diving", "signal"] as const, p.show);
      }),
    detail,
  );
  control(
    "source",
    () => "Value · " + piece()?.value,
    () =>
      modify((p) => {
        p.value = next(["oxygen", "filters", "signal"] as const, p.value as "oxygen");
      }),
    () => detail() && chosen === "other",
  );
  control(
    "signal",
    () => "Director channel · " + piece()?.channel,
    () =>
      modify((p) => {
        p.channel = (p.channel % 16) + 1;
      }),
    () => detail() && (piece()?.value === "signal" || piece()?.show === "signal"),
  );
  control(
    "low",
    () => "Warn at " + piece()?.low + "%",
    () =>
      modify((p) => {
        p.low = next([0, 10, 20, 25, 30, 50, 75], p.low!);
      }),
    meter,
  );
  control(
    "segments",
    () => (piece()?.segments ? "Segmented" : "Continuous"),
    () =>
      modify((p) => {
        p.segments = !p.segments;
      }),
    meter,
  );
  control(
    "cost",
    () => "Sample filters · " + stock,
    () => {
      stock = (stock + 1) % 4;
    },
    () => detail() && chosen === "craft",
  );
  control(
    "refill",
    () =>
      !stock ? "No filters left" : wet ? "Surface to refill" : sample === 100 ? "Tank full" : "Try refill · 1 filter",
    () => {
      if (stock && !wet && sample < 100) {
        stock--;
        sample = 100;
      }
    },
    () => detail() && chosen === "craft",
  );
  control(
    "row",
    () => (row() ? "Row " + (index + 1) + " / " + piece()?.rows?.length + " · " + row()!.label : "Choose a row"),
    () => {
      index = (index + 1) % piece()!.rows!.length;
    },
    () => menu() && !!piece()!.rows?.length,
  );
  control(
    "row-name",
    "Button text",
    (text) =>
      modify((p) => {
        p.rows![index].label = text?.trim() ?? "";
      }),
    hasRow,
    { kind: "field", holds: () => row()?.label ?? "" },
  );
  control(
    "action",
    () => "Action · " + row()?.action,
    () =>
      modify((p) => {
        const r = p.rows![index];
        r.action = next(gameActions, r.action);
        if (r.action === "signal") r.channel = 1;
        else delete r.channel;
      }),
    hasRow,
  );
  control(
    "target",
    () => "Toggle channel " + row()?.channel,
    () =>
      modify((p) => {
        const r = p.rows![index];
        r.channel = (r.channel! % 16) + 1;
      }),
    () => hasRow() && row()?.action === "signal",
  );
  control(
    "append",
    "＋  Menu row",
    () =>
      modify((p) => {
        p.rows!.push({ label: "Open map", action: "map" });
        index = p.rows!.length - 1;
      }),
    () => menu() && piece()!.rows!.length < 8,
  );
  control(
    "delete-row",
    "Remove row",
    () =>
      modify((p) => {
        p.rows!.splice(index, 1);
        index = 0;
      }),
    hasRow,
  );
  control(
    "first",
    "Move to front",
    () =>
      change((s) => {
        const a = s.game!.pieces;
        a.unshift(
          ...a.splice(
            a.findIndex((p) => p.id === chosen),
            1,
          ),
        );
      }),
    detail,
  );
  control(
    "remove",
    "Remove piece",
    async () => {
      await change((s) => {
        s.game!.pieces = s.game!.pieces.filter((p) => p.id !== chosen);
        if (!s.game!.pieces.length) delete s.game;
      });
      chosen = undefined;
    },
    detail,
    { tone: "warn" },
  );
  control(
    "off",
    "Remove all pieces",
    () =>
      change((s) => {
        delete s.game;
      }),
    () => overview() && !!pieces().length,
    { tone: "warn" },
  );
  const data = () => JSON.stringify({ schema: "game-layout/1", pieces: selected() ? [piece()] : pieces() });
  control(
    "keep",
    () => (selected() ? "Keep piece on device" : "Keep layout on device"),
    () => {
      try {
        localStorage.setItem(savedKey(), data());
        c.say("Kept for reuse on this device.");
      } catch {
        c.say("Storage unavailable.");
      }
    },
    () => !pending && !!pieces().length,
  );
  control(
    "copy",
    () => (selected() ? "Copy piece" : "Copy layout"),
    () => {},
    () => !pending && !!pieces().length,
    { kind: "copy", copy: data },
  );
  control(
    "recall",
    "Review saved layout",
    () => {
      try {
        review(localStorage.getItem(savedKey()) ?? "");
      } catch {
        c.say("Storage unavailable.");
      }
    },
    overview,
  );
  control("import", "Review pasted layout", review, () => overview() && !f.inXR, { kind: "field" });
  control(
    "credit",
    () => source,
    () => {},
    () => !!pending && !!source,
    { kind: "line" },
  );
  for (let i = 0; i < gameRoles.length; i++) {
    const part = () => pending?.pieces[i];
    control(
      "review-" + i,
      () =>
        names[part()!.id] +
        " · " +
        part()!.label +
        " · " +
        part()!.slot +
        (part()!
          .rows?.map((r) => " / " + r.action + (r.channel ? " " + r.channel : ""))
          .join("") ?? ""),
      () => {},
      () => !!part(),
      { kind: "line" },
    );
  }
  for (const merge of [true, false])
    control(
      merge ? "mix" : "replace",
      merge ? "Merge · replace matching pieces" : "Replace layout",
      async () => {
        const layout = pending!;
        await change((s) => {
          s.game = {
            schema: "game-layout/1",
            pieces: [
              ...(merge ? (s.game?.pieces ?? []).filter((p) => !layout.pieces.some((q) => q.id === p.id)) : []),
              ...layout.pieces,
            ],
          };
        });
        pending = undefined;
        chosen = undefined;
      },
      () => !!pending,
    );
}
