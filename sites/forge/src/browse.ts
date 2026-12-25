import { createDoorRatings, worldPeople, worldSigner } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { account } from "./cloud.js";
import { listed, results, publicFeed, type Feed, type Listing } from "./discovery.js";
import { catalog, origin, publisher, visit, currentDoors } from "./doors.js";

export function browser(kit: WorldKit, busy: () => boolean, edit: (row: Listing, play: boolean) => void, reviewHud?: (row:Listing)=>void, gone?: Parameters<typeof publicFeed>[3], down?: (row: Listing) => void) {
  const c = kit.controls,
    signer = worldSigner(),
    who = () => account(signer);
  const coord = (slug: string) => "37300:" + publisher + ":forge-" + slug;
  const tracker = (doors: typeof catalog) =>
    createDoorRatings({
      doors: doors.map((d) => ({ world: coord(d.slug), url: origin + "/" + d.slug })),
      me: who,
      counted: () => (who() && signer.more.includes("follows") ? worldPeople().follows() : null),
    });
  let ratings = tracker(catalog);
  const mark = (r: Listing) => (r.door ? ratings.mark(coord(r.door.slug)) : "");
  const rank = (r: Listing) => (r.door ? (ratings.tally(coord(r.door.slug))?.average ?? 0) : 0);
  let feed: Feed | null = null,
    rows: Listing[] = [],
    selection: Listing | undefined;
  let generation = 0,
    page = 0,
    search = "",
    category = "",
    rated = false,
    note = "";
  const actions: UiAction[] = [];
  function close() {
    generation++;
    feed = null;
    selection = undefined;
    rows = [];
    search = category = note = "";
    page = 0;
    rated = false;
  }
  const size = 4;
  let shown: Listing[] = [];
  function display() {
    shown = feed ? results(rows, feed, who(), search, category, rated ? rank : undefined) : [];
    page = Math.min(page, Math.max(0, Math.ceil(shown.length / size) - 1));
    c.add();
  }
  function show(which: Feed) {
    const owner = who(),
      token = ++generation;
    const valid = () => token === generation && owner === who();
    feed = which;
    selection = undefined;
    page = 0;
    rows = listed();
    note = "Checking relays…";
    display();
    // Start with the bundled catalog even offline. Merge the current
    // release and public notes independently, in either arrival order.
    let posts: Listing[] = [],
      doors = catalog;
    function combine() {
      const pinned = listed(doors),
        byPost = new Map(pinned.map((r) => [r.post, r]));
      rows = [...pinned, ...posts.filter((p) => !byPost.has(p.post)).map((p) => ({ ...p, door: undefined }))];
      display();
    }
    void currentDoors()
      .then((list) => {
        if (!valid()) return;
        doors = list;
        combine();
      })
      .catch(() => {})
      .then(() => {
        if (!valid()) return;
        ratings = tracker(doors);
        void ratings
          .load()
          .then(() => {
            if (valid()) display();
          })
          .catch(() => {});
      });
    void publicFeed(which, owner, valid, gone)
      .then((found) => {
        if (!valid()) return;
        posts = found;
        note = found.length ? "" : "No more verified posts returned";
        combine();
      })
      .catch(() => {
        if (valid()) {
          note = "Relays unavailable · Try refresh";
          display();
        }
      });
  }
  function add(a: UiAction) {
    actions.push({ ...a, section: "my-worlds", hidden: () => !feed || busy() || !!a.hidden?.() });
  }
  const details = () => !!selection;
  add({
    id: "fg-library",
    label: () => (selection ? "Back to " + feed : "Back to My Worlds"),
    icon: "previous",
    act() {
      if (selection) selection = undefined;
      else close();
      display();
    },
  });
  for (const name of ["Official", "Community", "My posts"] as const) {
    add({
      id: "fg-mode-" + name.split(" ")[0].toLowerCase(),
      label: name,
      icon: "list",
      hidden: () => details() || (name === "My posts" && !who()),
      on: () => feed === name,
      act() {
        category = search = "";
        show(name);
      },
    });
  }
  add({
    id: "fg-query",
    kind: "field",
    holds: () => search,
    fits: "plain",
    label: () => (search ? "Search · " + search : "Search worlds or creators"),
    hidden: details,
    act(s) {
      search = s?.trim().slice(0, 64) ?? "";
      page = 0;
      display();
    },
  });
  add({
    id: "fg-clear-query",
    label: "Clear search",
    hidden: () => details() || !search,
    act() {
      search = "";
      display();
    },
  });
  add({
    id: "fg-category",
    label: () => "Category · " + (category || "All"),
    hidden: details,
    act() {
      const cats = ["", "Doors", ...new Set(results(rows, feed!, who(), "", "").map((r) => r.category))];
      category = cats[(cats.indexOf(category) + 1) % cats.length];
      page = 0;
      display();
    },
  });
  add({
    id: "fg-rank",
    label: () => (rated ? "Door ratings · You and shared follows" : "What’s new"),
    icon: "list",
    hidden: details,
    act() {
      if (!who()) return c.say("Sign in for personal door ratings.");
      rated = !rated;
      page = 0;
      display();
    },
  });
  add({
    id: "fg-feed-status",
    kind: "line",
    label: () =>
      [feed, shown.length ? shown.length + " · " + (page + 1) + "/" + Math.ceil(shown.length / size) : "No matches", note]
        .filter(Boolean)
        .join(" · "),
    hidden: details,
    act() {},
  });
  for (let i = 0; i < size; i++) {
    const row = () => shown[page * size + i];
    add({
      id: "fg-result-" + i,
      icon: "look",
      hidden: () => details() || !row(),
      label: () => (row() ? [row().name, row().category, mark(row())].filter(Boolean).join(" · ") : ""),
      act() {
        selection = row();
        display();
      },
    });
  }
  for (const delta of [-1, 1]) {
    add({
      id: delta < 0 ? "fg-before" : "fg-after",
      label: delta < 0 ? "Previous" : "Next",
      hidden: () => details() || (delta < 0 ? !page : (page + 1) * size >= shown.length),
      act() {
        page += delta;
        display();
      },
    });
  }
  add({ id: "fg-check-feed", label: "Refresh posts", icon: "repeat", hidden: details, act: () => show(feed!) });
  add({
    id: "fg-listing-detail",
    kind: "line",
    hidden: () => !selection,
    label: () =>
      selection
        ? [
            selection.name,
            selection.author === publisher ? "Official" : selection.author.slice(0, 12),
            selection.door ? "Published door" : selection.candidate ? "Door candidate" : "Public post",
            mark(selection),
          ]
            .filter(Boolean)
            .join(" · ")
        : "",
    act() {},
  });
  add({
    id: "fg-summary",
    kind: "line",
    hidden: () => !selection?.door && !selection?.details,
    label: () => selection?.door?.summary ?? selection?.details?.summary ?? "",
    act() {},
  });
  add({
    id: "fg-edit-post",
    label: () => (selection?.author === who() ? "Edit" : "Edit a copy"),
    icon: "raise",
    tone: "primary",
    hidden: () => !selection,
    act: () => edit(selection!, false),
  });
  add({
    id:"fg-import-interface",
    label:"Review game HUD",
    icon:"look",
    hidden:()=>!selection||!reviewHud,
    act:()=>reviewHud?.(selection!),
  });
  add({
    id: "fg-travel",
    label: () => (selection?.door ? "Travel here" : selection?.tiles ? "Stream playtest" : "Playtest a copy"),
    icon: "play",
    hidden: () => !selection,
    act() {
      if (selection?.door && rows.some((r) => r.door?.post === selection?.post)) visit(kit, selection.door);
      else if (selection?.door) c.say("This door changed. Choose it again.");
      else edit(selection!, true);
    },
  });
  // Also for a world that isn't in My Worlds any more. One with a door stays open.
  const mine = () => !!selection && selection.author === who();
  add({ id: "fg-down-listed", label: "Take it down…", icon: "close", hidden: () => !mine() || !down || !!selection!.door, act: () => down!(selection!) });
  add({ id: "fg-down-listed-door", kind: "line", label: "This world has a door, and stays open.", hidden: () => !mine() || !selection!.door, act() {} });
  return { actions, show, close, active: () => !!feed };
}
