/**
 * What stands for a person while the Docent's file is on its way, or where it can't be had (docs/plans/docent-figure.md,
 * "Phase 3", slice 3): a plain, dim upright capsule at their height in their look's main colour, with their name and
 * mark over it as on every figure. Never the old figure of parts: the Docent is the only standard body, and this only
 * holds their place until it comes.
 *
 * It is a `Figure`, so a presence moves it as it moves any: the head where their head is, the body under it, the hands
 * where their hands are. Nothing is fetched for it, and it costs one draw.
 */
import { generatedLook, type Look } from "@nswp/core";
import * as THREE from "three";
import type { Figure } from "./figure.js";

/** The capsule's radius and how far it runs below the head's origin (the eyes), in metres: to a few cm off the floor. */
const RADIUS = 0.2;
const BELOW_EYES = 1.55;

/** A stand-in for someone, in their look's main colour, dim and a little see-through. */
export function createStandIn(look: Look | string): Figure {
  const wearing = typeof look === "string" ? generatedLook(look) : look;
  const metal = new THREE.MeshStandardMaterial({ color: new THREE.Color(wearing.color).multiplyScalar(0.6), roughness: 0.8, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false });
  const group = new THREE.Group();
  group.name = "stand-in";
  const head = new THREE.Group();
  // The body: a capsule from its shoulders to near the floor. A presence puts the torso 0.45 m under the head, so the
  // capsule is drawn from there: its top a little over the eyes, its bottom BELOW_EYES under them.
  const length = BELOW_EYES + 0.05 - RADIUS * 2;
  const geometry = new THREE.CapsuleGeometry(RADIUS, length, 4, 12);
  geometry.translate(0, 0.45 + 0.05 - RADIUS - length / 2, 0);
  const torso = new THREE.Mesh(geometry, metal);
  torso.name = "stand-in-body";
  const handGeometry = new THREE.SphereGeometry(0.04, 8, 6);
  const hands: [THREE.Mesh, THREE.Mesh] = [new THREE.Mesh(handGeometry, metal), new THREE.Mesh(handGeometry, metal)];
  for (const h of hands) h.visible = false;
  group.add(head, torso, ...hands);
  return {
    group,
    head,
    torso,
    hands,
    metal,
    look: wearing,
    tick() {},
    dispose() {
      geometry.dispose();
      handGeometry.dispose();
      metal.dispose();
    },
  };
}
