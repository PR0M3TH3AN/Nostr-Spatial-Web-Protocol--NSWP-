/**
 * The console's two tiles found by the words that press them (console-tiles.ts): "Menu" is the arch, the world's name
 * its tile, "Back to <world>" the arch while a game holds the visitor. `sheet.whereIs` and `pressLabelled` both read
 * them, so a test can always find what it can press (BitPortal's computers trial, 2026-12-16).
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { shown, tileNamed, whereTile, type ConsoleTiles } from "../src/console-tiles.js";

const room = () => {
  // As the console builds them: a 1 m plane scaled to the arm's size, in a group that follows the forearm.
  const group = new THREE.Group();
  group.position.set(0.2, 1.1, -0.3);
  const onArm = new THREE.Group();
  onArm.position.set(0, 0.05, 0);
  const arch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.2));
  arch.scale.setScalar(0.15);
  arch.position.set(-0.04, 0, 0);
  const worldTile = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
  worldTile.scale.setScalar(0.15);
  worldTile.position.set(0.14, 0, 0);
  onArm.add(arch, worldTile);
  group.add(onArm);
  const scene = new THREE.Scene();
  scene.add(group);
  return { group, onArm, arch, worldTile };
};
const near = (a: number[] | null, b: number[]) => {
  expect(a).not.toBeNull();
  a!.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6));
};

describe("the console's tiles by their words", () => {
  it("finds the arch by 'Menu' where it is drawn in the room, through its groups", () => {
    const r = room();
    const t: ConsoleTiles = { arch: r.arch, worldTile: r.worldTile, world: "The Grove", backToGame: false };
    near(whereTile("Menu", t), [0.16, 1.15, -0.3]);
    near(whereTile("The Grove", t), [0.34, 1.15, -0.3]);
    expect(tileNamed("Menu", t)?.does).toBe("open");
    expect(tileNamed("The Grove", t)?.does).toBe("world");
  });

  it("names the arch 'Back to <world>' only while a game holds the visitor", () => {
    const r = room();
    const t: ConsoleTiles = { arch: r.arch, worldTile: r.worldTile, world: "The Grove", backToGame: true };
    expect(tileNamed("Back to The Grove", t)?.tile).toBe(r.arch);
    expect(tileNamed("Back to The Grove", { ...t, backToGame: false })).toBeNull();
    // "Menu" still names the arch, as pressLabelled has always taken it.
    expect(tileNamed("Menu", t)?.tile).toBe(r.arch);
  });

  it("finds nothing that isn't drawn: the tile hidden, or any group it is in", () => {
    const r = room();
    const t: ConsoleTiles = { arch: r.arch, worldTile: r.worldTile, world: "The Grove", backToGame: false };
    r.onArm.visible = false;
    expect(shown(r.arch)).toBe(false);
    expect(whereTile("Menu", t)).toBeNull();
    r.onArm.visible = true;
    r.arch.visible = false;
    expect(whereTile("Menu", t)).toBeNull();
    near(whereTile("The Grove", t), [0.34, 1.15, -0.3]);
  });

  it("names nothing for other words, or a world's name where the world gave none", () => {
    const r = room();
    const t: ConsoleTiles = { arch: r.arch, worldTile: r.worldTile, world: null, backToGame: true };
    expect(tileNamed("Travel", t)).toBeNull();
    expect(tileNamed("Back to null", t)).toBeNull();
    expect(tileNamed("", t)).toBeNull();
  });
});
