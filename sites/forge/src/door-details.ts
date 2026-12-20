import { hintProblem, isHex64, worldMediaIssue, worldMediaTags, type Preview, type WorldMedia } from "@nswp/core";

// These are dependencies of the creator's signed post, never part of a private recipe.
export interface DoorDetails {
  summary: string;
  description: string;
  previews: Preview[];
  media: WorldMedia[];
}

export function detailTags(d: DoorDetails): string[][] {
  const [full, soft] = d.previews;
  if (!d.summary.trim() || d.summary.length > 150 || d.description.length > 400)
    throw Error("Add a short summary (150 characters) and up to 400 characters of details.");
  if (
    d.previews.length !== 2 ||
    full?.type !== "pano" ||
    soft?.type !== "pano-soft" ||
    full.width !== 2048 ||
    full.height !== 1024 ||
    soft.width !== 256 ||
    soft.height !== 128
  )
    throw Error("Capture both spawn previews again.");
  for (const file of [...d.previews, ...d.media]) {
    if (!isHex64(file.sha256) || file.url.length > 400 || hintProblem(file.url, file.sha256))
      throw Error("Invalid public Blossom file location.");
  }
  const problem = worldMediaIssue(d);
  if (problem) throw Error(problem);
  return [
    ["forge-details", "1", d.description],
    ["summary", d.summary],
    ...d.previews.map((p) => ["preview", p.url, p.type, p.sha256, p.width + "x" + p.height]),
    ...worldMediaTags(d),
  ];
}

// Parse only signed, canonical fields. Discovery never requests files.
export function doorDetails(post: { tags: string[][] }): DoorDetails | undefined {
  if (!post.tags.some((t) => t[0] === "forge-details")) return;
  const tags = post.tags.filter((t) => ["forge-details", "summary", "preview", "media"].includes(t[0]));
  const d: DoorDetails = { summary: tags[1]?.[1] ?? "", description: tags[0]?.[2] ?? "", previews: [], media: [] };
  for (const [key, url, type, sha256, size, alt = ""] of tags.slice(2)) {
    const [width, height] = (size ?? "").split("x").map(Number);
    if (key === "preview") d.previews.push({ url, type: type as Preview["type"], sha256, width, height });
    else d.media.push({ url, type: type as WorldMedia["type"], sha256, width, height, alt });
  }
  if (!post.tags.some((t) => t[0] === "forge-door") || JSON.stringify(tags) !== JSON.stringify(detailTags(d)))
    throw Error("Invalid door details.");
  return d;
}
