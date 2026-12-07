// The page of trials/jukebox-board.mjs: the jukebox's board, as `jukeboxBoard` draws it, hung in a dark hall at eye
// height and seen through the kit's camera (70°) from a place `d` metres off, at the size of the visitor's screen.
import * as THREE from "three";
import { jukeboxBoard, type Jukebox, type JukeboxBoard } from "../packages/sdk/src/music.js";

declare global {
  interface Window {
    show(o: { board: JukeboxBoard; readFrom?: number; width?: number; d: number }): { width: number; height: number; letters: number };
  }
}
const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.style.margin = "0";
document.body.append(renderer.domElement);
let shown: THREE.Mesh | null = null;
window.show = ({ board, readFrom, width, d }) => {
  const juke = { board, onChange: () => () => undefined } as unknown as Jukebox;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0a10);
  shown = jukeboxBoard(juke, { ...(readFrom ? { readFrom } : {}), ...(width ? { width } : {}) });
  shown.position.set(0, 1.6, -d);
  scene.add(shown);
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  const cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 700);
  cam.position.set(0, 1.6, 0);
  renderer.render(scene, cam);
  return shown.userData.size;
};
document.title = "ready";
