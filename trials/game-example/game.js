// A game with its own interface, written as a world writes one: the reference the game standard is checked against
// (docs/world-owned-interface.md; trials/game-standard.mjs). It draws its own front page, play, pause and saves
// panels over any kit world, and follows the standard:
//
// - Quiet presence, and its tile as the arch's toggle: `worldMenu({ name, icon, press, toggle: true })`.
// - The summons and its own Escape open and close its own menu (pause), never BitPortal's.
// - BitPortal's menu (the arch) hides every panel of its own and lets go of held keys and play; put away, the same
//   panel, scroll and focus come back.
// - Its saves panel carries a Sign in press that opens the kit's own sign-in (`controls.run("signer")`), never a form.
//
// Every part a game needs is marked for the checks: `data-nswp-game` on its interface's root, `data-nswp-game-panel`
// on each panel. `window.__game` says what it holds, for the trial only.
//
//   window.__startGame(controls) // after the world has started
window.__startGame = (controls) => {
  const NAME = "Lantern Run";
  const css = `
#game { position: fixed; inset: 0; z-index: 10; display: grid; place-items: center; pointer-events: none;
  font: 16px/1.4 system-ui, sans-serif; color: #fff7e0; }
#game[hidden] { display: none; }
#game .panel { pointer-events: auto; min-width: 260px; max-width: 86vw; padding: 18px 20px; border-radius: 14px;
  background: rgba(20, 14, 4, .92); border: 2px solid #ffc94d; display: grid; gap: 10px; }
#game .panel[hidden] { display: none; }
#game button { font: inherit; padding: 10px 14px; border-radius: 9px; border: 1px solid #ffc94d; background: #3a2a08; color: inherit; }
#game button:focus-visible { outline: 3px solid #fff; }
#game .slots { max-height: 140px; overflow: auto; display: grid; gap: 6px; }
#game .play { pointer-events: auto; position: fixed; left: 16px; bottom: 16px; padding: 8px 12px; border-radius: 9px;
  background: rgba(20, 14, 4, .8); border: 1px solid #ffc94d; }
#game .play[hidden] { display: none; }`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);

  const root = document.createElement("div");
  root.id = "game";
  root.dataset.nswpGame = "interface";
  const button = (id, words, act) => {
    const b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.textContent = words;
    b.addEventListener("click", act);
    return b;
  };
  const panel = (name, ...kids) => {
    const p = document.createElement("div");
    p.className = "panel";
    p.dataset.nswpGamePanel = name;
    p.hidden = true;
    p.append(...kids);
    return p;
  };
  const title = (words) => Object.assign(document.createElement("b"), { textContent: words });
  const slots = document.createElement("div");
  slots.className = "slots";
  for (let i = 1; i <= 12; i++) slots.append(button(`slot-${i}`, `Slot ${i}: the field, ${i * 3} lights`, () => {}));

  const game = {
    panel: "front",
    paused: "",
    presses: 0,
    held: new Set(),
    playTicks: 0,
    focus: "",
    stashed: null,
    clicks: [],
  };
  window.__game = game;

  const panels = {
    front: panel("front", title(NAME), button("play", "Play", () => show("play")), button("front-saves", "Saves", () => show("saves"))),
    pause: panel("pause", title("Paused"), button("resume", "Resume", () => show("play")), button("pause-saves", "Saves", () => show("saves")), button("quit", "Back to the front", () => show("front"))),
    saves: panel(
      "saves",
      title("Saves"),
      slots,
      // The kit's own sign-in, the same as the You row's: never a form of the game's.
      button("sign-in", "Sign in to keep these", () => (game.signIn = controls.run("signer"))),
      button("saves-back", "Back", () => show(game.came ?? "front")),
    ),
  };
  const playBar = document.createElement("div");
  playBar.className = "play";
  playBar.dataset.nswpGamePanel = "play";
  playBar.hidden = true;
  playBar.append(button("score", "Lights: 0", () => game.clicks.push("score")));
  root.append(...Object.values(panels), playBar);
  document.body.append(root);
  // Its own last focus: by the time BitPortal's menu says it opened, focus is on the arch.
  root.addEventListener("focusin", (e) => {
    if (e.target instanceof HTMLElement && e.target.id) game.focus = e.target.id;
  });

  const first = { front: "play", pause: "resume", saves: "slot-1", play: "score" };
  function show(name) {
    if (name === "saves") game.came = game.panel === "saves" ? game.came : game.panel;
    game.panel = name;
    game.paused = name === "pause" ? "menu" : "";
    for (const [k, p] of Object.entries(panels)) p.hidden = k !== name;
    playBar.hidden = name !== "play";
    // A round is played only on the play panel: the kit's bar steps aside for it.
    controls.setPlaying(name === "play");
    document.getElementById(first[name])?.focus();
  }

  // The game's own menu: its tile's press and the summons. On play it pauses; on pause it resumes.
  const menu = () => {
    game.presses++;
    if (game.panel === "play") show("pause");
    else if (game.panel === "pause") show("play");
  };
  controls.setPresence("quiet");
  controls.worldMenu({ name: NAME, icon: "trophy", press: menu, toggle: true });

  addEventListener("keydown", (e) => {
    if (!root.hidden && e.key.length === 1) game.held.add(e.key);
    if (e.key === "Escape" && !root.hidden) {
      if (game.panel === "play") show("pause");
      else if (game.panel === "pause") show("play");
      else if (game.panel === "saves") show(game.came ?? "front");
    }
  });
  addEventListener("keyup", (e) => game.held.delete(e.key));

  // BitPortal's interface over the game: everything of the game's hidden, held keys let go, play suspended; put away,
  // the same panel, scroll and focus.
  controls.onSignal((name) => {
    if (name === "menuOpen" && !game.stashed) {
      game.stashed = { panel: game.panel, scroll: slots.scrollTop, focus: game.focus ?? "" };
      game.held.clear();
      if (game.panel === "play") controls.setPlaying(false);
      game.paused = game.panel === "play" ? "visitor" : game.paused;
      root.hidden = true;
    } else if (name === "menuClose" && game.stashed) {
      const was = game.stashed;
      game.stashed = null;
      root.hidden = false;
      for (const [k, p] of Object.entries(panels)) p.hidden = k !== was.panel;
      playBar.hidden = was.panel !== "play";
      game.panel = was.panel;
      game.paused = was.panel === "pause" ? "menu" : "";
      controls.setPlaying(was.panel === "play");
      slots.scrollTop = was.scroll;
      if (was.focus) document.getElementById(was.focus)?.focus();
    }
  });
  setInterval(() => {
    if (game.panel === "play" && !root.hidden) game.playTicks++;
  }, 50);
  show("front");
  return game;
};
