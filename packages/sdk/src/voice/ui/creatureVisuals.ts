/**
 * A stand-in for CHIMERA's own `ui/creatureVisuals.ts`, which the kit doesn't carry: the vendored `chimera/types.ts`
 * (kept byte for byte as nswp-agents has it, its hash pinned in assets/voice/PROVENANCE.md) names this file's type for
 * one field of its creatures, which the kit's voice never uses. Types only: nothing here runs.
 */
export type CreatureVisual = Record<string, unknown>;
