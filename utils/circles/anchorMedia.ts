export type AnchorMediaFields = {
  anchorType?: string | null;
  type?: string | null;
  anchorThumbnail?: string | null;
  anchorImage?: string | null;
  anchorVideo?: string | null;
  mediaUrl?: string | null;
  backgroundImage?: string | null;
};

export function getAnchorKind(anchor: AnchorMediaFields | null | undefined): string {
  return anchor?.anchorType || anchor?.type || "text";
}

export function isVideoAnchor(anchor: AnchorMediaFields | null | undefined): boolean {
  return getAnchorKind(anchor) === "video";
}

function nonEmpty(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function getAnchorPreviewImage(
  anchor: AnchorMediaFields | null | undefined,
): string | null {
  if (!anchor) return null;

  const kind = getAnchorKind(anchor);
  const thumbnail = nonEmpty(anchor.anchorThumbnail);
  const image = nonEmpty(anchor.anchorImage);
  const background = nonEmpty(anchor.backgroundImage);

  if (kind !== "image" && kind !== "image_text" && kind !== "video") {
    return background;
  }

  const legacy = kind === "video" ? null : nonEmpty(anchor.mediaUrl);
  return thumbnail ?? image ?? legacy ?? background;
}
