/**
 * The JSON Schemas are structural: they must accept every vector the full
 * validator accepts, and reject the structural failures they can express.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { decodeArrival } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const load = (p: string) => JSON.parse(readFileSync(join(root, p), "utf8"));

const ajv = new Ajv2020({ strict: false, allErrors: true });
for (const s of ["agents-interaction", "agents-answer", "agents-download", "entry-assertion", "pass", "device-grant", "grant", "world-grant", "world-event", "manifest", "portal", "arrival", "look", "list", "performance", "spatial-comment"]) {
  ajv.addSchema(load(`schemas/${s}.schema.json`), `${s}.schema.json`);
}
const validate = (schema: string, data: unknown) => ajv.validate(`${schema}.schema.json`, data);

describe("JSON Schemas agree with the vectors", () => {
  it("binds an answer to a request and separates skipping from granting", () => {
    const { interaction, written } = load("vectors/agents.json");
    const answer = JSON.parse(written.answer.content);
    expect(validate("agents-interaction", interaction)).toBe(true);
    expect(interaction.id).toBe(answer.id);
    expect(validate("agents-answer", answer)).toBe(true);
    for (const extra of [{ skip: true }, { answers: [-1] }, { answers: [" "] }, { allowAlways: true }])
      expect(validate("agents-answer", { ...answer, ...extra })).toBe(false);
    expect(validate("agents-interaction", { ...interaction, questions: [{ ...interaction.questions[0], free: true }] })).toBe(false);
  });
  it("requests an offered Agents file without ever taking a path", () => {
    const first = JSON.parse(load("vectors/agents.json").written.download.content);
    const next = { ...first, transfer: "b".repeat(32), ack: "a".repeat(64) };
    for (const request of [first, next, { ...next, cancel: true }]) expect(validate("agents-download", request)).toBe(true);
    for (const request of [{ ...first, path: "/other" }, { ...first, cancel: true }, { ...first, ack: next.ack }])
      expect(validate("agents-download", request)).toBe(false);
  });
  it("world events", () => {
    for (const v of load("vectors/world-events.json").vectors) {
      if (v.expect.valid) expect(validate("world-event", v.event), v.name).toBe(true);
    }
    const byName = Object.fromEntries(load("vectors/world-events.json").vectors.map((v: { name: string }) => [v.name, v]));
    for (const n of ["missing_required", "entry_not_https", "wrong_kind"]) expect(validate("world-event", byName[n].event), n).toBe(false);
  });

  it("manifests", () => {
    for (const v of load("vectors/manifests.json").manifests) {
      if (v.expect.valid) expect(validate("manifest", v.manifest), v.name).toBe(true);
    }
    const byName = Object.fromEntries(load("vectors/manifests.json").manifests.map((v: { name: string }) => [v.name, v]));
    for (const n of ["bad_publisher_key", "wrong_schema", "insecure_entry"]) expect(validate("manifest", byName[n].manifest), n).toBe(false);
  });

  it("spatial comments", () => {
    const { reading } = load("vectors/spatial-comments.json");
    for (const v of reading) if (v.expect) expect(validate("spatial-comment", v.comment), v.name).toBe(true);
    for (const n of ["too_far", "half_a_millimetre", "no_marks", "too_many_points", "too_many_marks", "another_mode", "milliseconds", "not_a_secure_site", "more_than_an_origin", "too_few_numbers", "a_bad_address", "another_version", "another_type"]) expect(validate("spatial-comment", reading.find((v: { name: string }) => v.name === n).comment), n).toBe(false);
  });

  it("performances", () => {
    const { vectors } = load("vectors/performances.json");
    for (const v of vectors) if (v.expect.valid) expect(validate("performance", v.performance), v.name).toBe(true);
    // What it can say structurally: not an object, another format, no tempo, no parts, a part of no kind, no bar length
    // and no bar's beats, a bar of no beats. (Not whether there is one bar's beats to each bar: core says that.)
    for (const n of ["not_an_object", "another_format", "no_tempo", "no_parts", "a_part_of_no_kind", "unmetered_with_no_bar_beats", "a_bar_of_no_beats"]) expect(validate("performance", vectors.find((v: { name: string }) => v.name === n).performance), n).toBe(false);
  });

  it("portals", () => {
    for (const v of load("vectors/portals.json").portals) expect(validate("portal", v.portal), v.name).toBe(v.expect.valid);
  });

  it("arrivals and assertions", () => {
    for (const v of load("vectors/arrivals.json").vectors) {
      const r = decodeArrival(v.value);
      if (r.ok && v.expect.warnings.length === 0) expect(validate("arrival", r.value), v.name).toBe(true);
    }
    for (const v of load("vectors/assertions.json").vectors) {
      if (v.expect.valid) expect(validate("entry-assertion", v.event), v.name).toBe(true);
    }
  });

  it("passes", () => {
    const { vectors } = load("vectors/passes.json");
    for (const v of vectors) if (v.expect.valid) expect(validate("pass", v.event), v.name).toBe(true);
    for (const n of ["wrong_kind", "no_session_key"]) expect(validate("pass", vectors.find((v: { name: string }) => v.name === n).event), n).toBe(false);
    // A device grant that came with a pass that checks out is one by its shape; a pass is not a device grant.
    for (const v of vectors) if (v.expect.valid && v.device) expect(validate("device-grant", v.device), v.name).toBe(true);
    expect(validate("device-grant", vectors.find((v: { name: string }) => v.name === "a_pass_is_not_a_grant").device)).toBe(false);
    expect(validate("pass", vectors.find((v: { name: string }) => v.name === "made_by_a_device").device)).toBe(false);
  });

  it("grants", () => {
    const { vectors } = load("vectors/grants.json");
    for (const v of vectors) if (v.expect.valid) expect(validate("grant", v.event), v.name).toBe(true);
    for (const n of ["a_pass_is_not_a_grant", "names_a_site", "no_bridge"]) expect(validate("grant", vectors.find((v: { name: string }) => v.name === n).event), n).toBe(false);
    // And the pass schema refuses a grant.
    expect(validate("pass", vectors[0].event)).toBe(false);
  });

  it("world grants", () => {
    const { worlds, vectors: home } = load("vectors/grants.json");
    for (const v of worlds.vectors) if (v.expect.valid) expect(validate("world-grant", v.event), v.name).toBe(true);
    for (const n of ["a_home_grant_is_not_a_world_grant", "a_pass_is_not_a_world_grant", "a_plain_site"]) expect(validate("world-grant", worlds.vectors.find((v: { name: string }) => v.name === n).event), n).toBe(false);
    // The three are told apart by their shape alone.
    expect(validate("grant", worlds.vectors[0].event)).toBe(false);
    expect(validate("pass", worlds.vectors[0].event)).toBe(false);
    expect(validate("world-grant", home[0].event)).toBe(false);
  });

  it("lists", () => {
    const { vectors } = load("vectors/lists.json");
    for (const v of vectors) if (v.expect.valid) expect(validate("list", v.event), v.name).toBe(true);
    for (const n of ["missing_d", "wrong_kind"]) expect(validate("list", vectors.find((v: { name: string }) => v.name === n).event), n).toBe(false);
  });

  it("looks, inline", () => {
    const { inline } = load("vectors/looks.json");
    for (const v of inline) {
      let json: unknown;
      try {
        json = JSON.parse(v.text);
      } catch {
        continue;
      }
      // Structural only: the schema can't see the length limit, and unknown values are not errors.
      if (v.expect.valid) expect(validate("look", json), v.name).toBe(true);
    }
    for (const n of ["no_seed", "seed_too_short", "not_an_object"]) expect(validate("look", JSON.parse(inline.find((v: { name: string }) => v.name === n).text)), n).toBe(false);
  });
});
