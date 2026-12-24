// The anchor for a titled text block, e.g. "Next Steps" becomes "next-steps".
export function sectionId(block) {
  if (block.type !== "text" || !block.title) return undefined;
  return block.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
