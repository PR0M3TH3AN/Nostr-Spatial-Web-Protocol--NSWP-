import { FarSquare } from "./far-square.js";
import * as T from "three";
import type { FarTiming } from "./far-bake.js";
import { farBytes, type FarBody, type FarBook, type FarVan } from "./far-sheet.js";
import { FarStage, type FarLight, type FarMode } from "./far-stage.js";

document.title = "Far pictures · Forge";
const farHost = document.getElementById("stage")!;
farHost.innerHTML = `<style>
*{box-sizing:border-box}
body{font:15px system-ui,sans-serif;color:#f7f1e7;background:#152629}
#stage{display:flex;flex-direction:column;height:100dvh}
header,footer,nav,fieldset,label{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header,footer{padding:14px 22px;justify-content:space-between}
h1{margin:0;font-size:21px;font-weight:620;letter-spacing:-.6px}
small{color:#adbfbc;font-size:12px;letter-spacing:1px;text-transform:uppercase}
fieldset{padding:3px;margin:0;gap:1px;border:1px solid #456062;border-radius:11px;flex-wrap:nowrap}
button{border:0;border-radius:8px;color:inherit;background:transparent;font:inherit;padding:8px 12px;cursor:pointer}
button:hover{background:#31494b}
button[aria-pressed=true]{background:#f5cc86;color:#19282b}
main{position:relative;flex:1;min-height:150px;isolation:isolate}
canvas{width:100%;height:100%;position:absolute;inset:0;z-index:-1}
main:after{content:"";position:absolute;top:0;bottom:0;left:50%;border-left:2px solid #fff9;pointer-events:none}
aside{position:absolute;left:14px;top:14px;padding:9px 14px;background:#102126df;border-radius:9px}
aside+aside{left:calc(50% + 14px)}
aside span{display:block;color:#c9d9d7;font-variant-numeric:tabular-nums;font-size:13px;margin-top:3px}
output{position:absolute;inset:0;display:grid;place-content:center;gap:12px;z-index:2;background:#172c30}
input{accent-color:#efc47a;cursor:pointer}
input[type=range]{width:clamp(100px,18vw,340px)}
input[type=checkbox]{width:20px;height:20px}
b{font-variant-numeric:tabular-nums;min-width:46px}
main.square:after{display:none}
#play,#xr,#turn,#square,#change{border:1px solid #5e7779}
[hidden]{display:none}
@media(max-width:780px){body{font-size:13px}header,footer{padding:8px}button{padding:7px}nav,footer,label{gap:6px}aside{padding:6px;left:4px}aside+aside{left:calc(50% + 4px)}}
</style>
<header><div><small>Forge &nbsp;/&nbsp; Movement studies</small><h1>Far pictures</h1></div>
<nav><fieldset aria-label="Light" id="light"></fieldset><fieldset aria-label="Cast size" id="count"></fieldset>
<button id="square">Town square</button><button id="change" hidden>Repaint chairs</button><button id="turn">Turn van</button><button id="play">Pause</button><button id="xr" hidden>Enter VR</button></nav></header>
<main><aside>Models<span id="left"></span></aside><aside><strong id="kind">Pictures</strong><span id="right"></span></aside>
<output><strong>Preparing the cast</strong><progress max="10" value="0"></progress></output></main>
<footer><label>Distance <input type="range" min="6" max="100" value="25" id="distance"><b id="meters"></b></label>
<fieldset aria-label="Right side" id="mode"></fieldset>
<label><input type="checkbox" id="mark">Show which are pictures</label></footer>`;

const farGet = <T extends HTMLElement = HTMLElement>(s: string) => farHost.querySelector<T>(s)!;
const farMessage = farGet("output strong");
const farJob = new Worker("./far-worker.js", { type: "module" });
const farBodies: FarBody[] = [],
  farTimes: FarTiming[] = [];
let farClosed = false,
  farDispose: (() => void) | undefined;
function farError(message: string) {
  farJob.terminate();
  farMessage.textContent = message;
  farGet("output").hidden = false;
}
farJob.onerror = farJob.onmessageerror = () => farError("Could not prepare the pictures.");
farJob.onmessage = ({ data }) => {
  if (data.error) return farError(data.error);
  farTimes.push(data.timing);
  if (data.body) farBodies.push(data.body);
  farGet<HTMLProgressElement>("progress").value = farTimes.length;
  farMessage.textContent = "Preparing the cast · " + farTimes.length + " / 10";
  if (data.book) {
    farJob.terminate();
    farOpen(data.van, data.book).catch((e) => farError(String(e)));
  }
};
farJob.postMessage("start");
addEventListener("pagehide", (e) => {
  if (e.persisted) return;
  farClosed = true;
  farJob.terminate();
  farDispose?.();
});

async function farOpen(van: FarVan, book: FarBook) {
  const renderer = new T.WebGLRenderer({ antialias: true, stencil: true });
  const main = farGet("main");
  main.appendChild(renderer.domElement);
  const scene = new FarStage(farBodies, van, book);
  const eye = new T.Vector3(0, 1.6, 0);
  const cam = new T.PerspectiveCamera(51, 1, 0.08, 250);
  const rig = new T.Group();
  rig.add(cam);
  scene.scene.add(rig);
  cam.position.copy(eye);
  let paused = false,
    time = 0,
    previous = 0,
    simulated = false;
  let w = 0,
    h = 0;
  const distance = farGet<HTMLInputElement>("#distance"),
    mark = farGet<HTMLInputElement>("#mark");
  const play = farGet<HTMLButtonElement>("#play");
  function resize() {
    w = Math.max(2, main.clientWidth & ~1);
    h = Math.max(2, main.clientHeight);
    renderer.setSize(w, h, false);
    cam.aspect = (w * 0.5) / h;
    cam.updateProjectionMatrix();
  }
  const left = farGet("#left"),
    right = farGet("#right"),
    kind = farGet("#kind"),
    meters = farGet("#meters");
  let square: FarSquare | undefined;
  let longestRenderMs=0;
  let refresh = 0;
  function draw(dt: number) {
    const xr = renderer.xr.isPresenting;
    if (xr) renderer.xr.getCamera().getWorldPosition(eye);
    else {
      if (w !== (main.clientWidth & ~1) || h !== main.clientHeight) resize();
      cam.position.set(0, 1.6, 0);
      cam.rotation.set(-Math.atan(0.65 / scene.distance), 0, 0);
      eye.copy(cam.position);
    }
    if (square) {
      if(!square.prepare(eye,scene.distance)) {
        left.textContent="Preparing the first poses";
        return;
      }
      scene.show(false,false);
      scene.lamp.position.set(3,3,-scene.distance+1);
      square.update(eye,scene.distance,paused?0:dt,scene.mode!=="models");
      renderer.setScissorTest(false);
      renderer.setViewport(0,0,w,h);
      cam.aspect=w/h;
      cam.updateProjectionMatrix();
      square.submit(renderer);
      const start=performance.now();
      renderer.render(scene.scene,cam);
      longestRenderMs=Math.max(longestRenderMs,performance.now()-start);
      refresh-=dt;
      if (refresh<=0) {
        refresh=.15;
        const data=square.stats();
        left.textContent=data.ready<17 ? "Preparing pictures · "+data.ready+" / 17" :
          data.furniture+data.people+" of 60 in pictures · "+data.draws+" draws";
        meters.textContent=scene.distance+" m";
      }
      return;
    }
    const view = xr ? renderer.xr.getCamera().cameras[0] : cam;
    const focal =
      xr && view?.viewport
        ? view.viewport.w * view.projectionMatrix.elements[5] * 0.5
        : h * cam.projectionMatrix.elements[5] * 0.5;
    scene.update(time, dt, eye, focal, xr || simulated, xr);
    if (xr) {
      renderer.setScissorTest(false);
      scene.show(true, true);
      renderer.render(scene.scene, cam);
    } else {
      renderer.setScissorTest(true);
      for (let side = 0; side < 2; side++) {
        renderer.setScissor((side * w) / 2, 0, w / 2, h);
        renderer.setViewport((side * w) / 2, 0, w / 2, h);
        scene.show(!side, !!side);
        renderer.render(scene.scene, cam);
      }
      renderer.setScissorTest(false);
    }
    refresh -= dt;
    if (refresh > 0) return;
    refresh = 0.12;
    const metrics = scene.stats();
    const label = (a: typeof metrics.mixed) =>
      a.draws + (a.draws === 1 ? " draw · " : " draws · ") + a.triangles.toLocaleString("en-US") + " triangles";
    const write = (node: HTMLElement, value: string) => {
      if (node.textContent !== value) node.textContent = value;
    };
    write(left, label(metrics.models));
    write(right, label(metrics.mixed));
    write(kind, metrics.pictures + " of " + metrics.people + " in pictures");
    write(meters, scene.distance + " m");
  }
  const choices = <T extends string | number>(id: string, values: T[], action: (v: T) => void) => {
    const buttons = values.map((value) => {
      const b = document.createElement("button");
      b.textContent = typeof value === "number" ? String(value) : value[0].toUpperCase() + value.slice(1);
      b.onclick = () => select(value);
      farGet(id).appendChild(b);
      return b;
    });
    function select(v: T) {
      action(v);
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(values[i] === v)));
    }
    select(values[0]);
    return select;
  };
  const light = choices<FarLight>("#light", ["Morning", "Evening", "Rain"], (v) => scene.weather(v));
  const count = choices<number>("#count", [9, 30, 100], (n) => (scene.count = n));
  const mode = choices<FarMode>("#mode", ["pictures", "auto", "models"], (v) => (scene.mode = v));
  farGet("#square").onclick=()=>{
    if (square) {
      square.dispose();
      square=undefined;
      scene.cards.paint.needsUpdate=scene.cards.face.needsUpdate=true;
      resize();
    } else {
      // The legacy diagnostic and the live path never need both sets of
      // GPU textures together. Only the comparison page keeps both CPU sets.
      scene.cards.paint.dispose();
      scene.cards.face.dispose();
      longestRenderMs=0;
      square=new FarSquare(farBodies);
      scene.scene.add(square.group);
    }
    main.classList.toggle("square",!!square);
    farGet("#square").textContent=square?"Side by side":"Town square";
    farGet("#change").hidden=!square;
    farGet("#change").textContent="Repaint chairs";
    farGet("#turn").hidden=farGet("#count").hidden=mark.parentElement!.hidden=right.parentElement!.hidden=!!square;
    farGet("#mode button").hidden=!!square;
    left.parentElement!.firstChild!.textContent=square?"Town square":"Models";
    mode(square?"auto":"pictures");
    refresh=0;
  };
  farGet("#change").onclick=()=>{
    square?.change();
    const b=farGet("#change");
    b.textContent=b.textContent==="Repaint chairs"?"Undo paint":"Repaint chairs";
  };
  mark.onchange = () => (scene.mark = mark.checked);
  distance.oninput = () => (scene.distance = +distance.value);
  farGet("#turn").onclick = () => (scene.vanHeading += Math.PI / 4);
  play.onclick = () => {
    paused = !paused;
    play.textContent = paused ? "Play" : "Pause";
  };
  const enter = farGet<HTMLButtonElement>("#xr");
  if (navigator.xr) {
    navigator.xr
      .isSessionSupported("immersive-vr")
      .then((ok) => (enter.hidden = !ok))
      .catch(() => {});
    enter.onclick = async () => {
      try {
        const session = await navigator.xr!.requestSession("immersive-vr", { requiredFeatures: ["local-floor"] });
        renderer.xr.enabled = true;
        cam.position.set(0, 0, 0);
        cam.rotation.set(0, 0, 0);
        session.addEventListener("select", () =>
          light(scene.light === "Morning" ? "Evening" : scene.light === "Evening" ? "Rain" : "Morning"),
        );
        session.addEventListener("squeeze", () => mode(scene.mode === "auto" ? (square ? "models" : "pictures") : "auto"));
        session.addEventListener("end", () => {
          renderer.xr.enabled = false;
          resize();
        });
        await renderer.xr.setSession(session);
      } catch {
        enter.textContent = "Try VR again";
      }
    };
  }
  farDispose = () => {
    renderer.setAnimationLoop(null);
    square?.dispose();
    scene.dispose();
    renderer.dispose();
  };
  resize();
  for (const texture of [scene.cards.paint, scene.cards.face]) {
    await new Promise(requestAnimationFrame);
    if (farClosed) return;
    renderer.initTexture(texture);
  }
  draw(1);
  farGet("output").hidden = true;
  // Bounded, local comparison controls. The trial takes its screenshots
  // after both halves have advanced to the same requested instant.
  Object.assign(window, {
    farTrial: {
      timing: farTimes,
      bytes: farBytes,
      presenting: () => renderer.xr.isPresenting,
      square: () => square && ({
        ...square.stats(), longestRenderMs,
        rendererCalls: renderer.info.render.calls,
        rendererTriangles: renderer.info.render.triangles,
      }),
      show(m: number, n: number, weather: FarLight, style: FarMode, highlight = false, headset = false) {
        if (
          ![9, 30, 100].includes(n) ||
          !(m >= 6 && m <= 100) ||
          !["Morning", "Evening", "Rain"].includes(weather) ||
          !["pictures", "models", "auto"].includes(style)
        )
          throw Error("Choose a displayed comparison");
        time = 1.75;
        paused = true;
        play.textContent = "Play";
        simulated = headset;
        scene.mark = mark.checked = highlight;
        distance.value = String(m);
        scene.distance = m;
        count(n);
        light(weather);
        mode(style);
        draw(1);
        return scene.stats();
      },
    },
  });
  renderer.setAnimationLoop((ms) => {
    const dt = previous ? Math.min(0.1, (ms - previous) / 1000) : 0;
    previous = ms;
    if (!paused) time += dt;
    draw(dt);
  });
}
