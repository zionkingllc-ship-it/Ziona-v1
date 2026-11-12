const BLOCK_TAGS = new Set([
  "p",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "table",
  "section",
  "article",
  "br",
  "hr",
]);

const CHARS_PER_LINE = 18;
const MAX_LINES = 15;
const MAX_CHARS = CHARS_PER_LINE * MAX_LINES;

export function isHtml(text?: string): boolean {
  return !!text && /<[a-zA-Z][^>]*>/.test(text);
}

/** Vertical margin cost (in lines) mirroring AnchorHtmlText tagsStyles. */
function marginCostForTag(tagName: string): number {
  switch (tagName) {
    case "h1":
      return 0.7;
    case "h2":
      return 0.5;
    case "h3":
    case "h4":
      return 0.4;
    case "li":
      return 0.2;
    case "br":
    case "hr":
      return 0.5;
    case "p":
    case "div":
    case "ul":
    case "ol":
    case "blockquote":
    case "pre":
    case "table":
    case "section":
    case "article":
    case "h5":
    case "h6":
    default:
      return 0.5;
  }
}

function outerTagName(block: string): string {
  const m = block.match(/^\s*<\s*([a-zA-Z0-9]+)/);
  return m ? m[1].toLowerCase() : "p";
}

/**
 * Whitespace-aware line estimate for a single HTML block.
 * Preserves original spacing — never strips — but counts it so pagination
 * doesn't overflow the card:
 * - <br> each cost 1 rendered line
 * - <hr> costs 1 line
 * - literal \n inside text costs 1 line each
 * - &nbsp;-only blocks render a line (non-collapsing), plain empty blocks cost margin only
 */
export function blockLineCost(block: string): number {
  const margin = marginCostForTag(outerTagName(block));
  const brCount = (block.match(/<br\s*\/?>/gi) || []).length;
  const hrCount = (block.match(/<hr\b[^>]*\/?>/gi) || []).length;
  const hasNbsp = /&nbsp;|&#160;|&#xA0;/i.test(block);

  const decoded = block
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&#10;|&#13;/g, "\n");
  const trimmed = decoded.trim();
  const newlineCount = (trimmed.match(/\n/g) || []).length;
  const textChars = trimmed.replace(/\n/g, "").length;

  // Truly empty (<p></p>, <p>   </p>): margin only, no text line.
  if (textChars === 0 && newlineCount === 0 && brCount === 0 && hrCount === 0) {
    if (trimmed.length === 0 && hasNbsp) return 1 + margin; // <p>&nbsp;</p> renders a line
    return margin;
  }

  const textLines =
    textChars === 0 && newlineCount === 0
      ? 0
      : Math.ceil(textChars / CHARS_PER_LINE) + newlineCount;

  return textLines + brCount + hrCount + margin;
}

/** Total estimated lines for a full HTML fragment (sum of block costs). */
export function estimateHtmlLines(html: string): number {
  const blocks = splitTopLevelBlocks(html);
  return blocks.reduce((total, b) => total + blockLineCost(b), 0);
}

function isWhitespaceBlock(block: string): boolean {
  const decoded = block
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .trim();
  if (decoded.length > 0) return false;
  return /<br\s*\/?>|&nbsp;|&#160;|&#xA0;/i.test(block) || true;
}

/** Splits plain text into line-bounded chunks, preserving newlines. */
export function chunkText(text: string): string[] {
  if (!text) return [];
  const lines = text.split("\n");
  const chunks: string[] = [];
  let current: string[] = [];
  let currentLines = 0;

  const lineCost = (line: string): number =>
    line.length === 0 ? 1 : Math.max(1, Math.ceil(line.length / CHARS_PER_LINE));

  const flush = () => {
    if (current.length > 0) {
      const joined = current.join("\n");
      if (joined.length > 0) chunks.push(joined);
      current = [];
      currentLines = 0;
    }
  };

  for (const line of lines) {
    const cost = lineCost(line);
    // Single wrapped line taller than a slide: slice by chars, each slice its own slide.
    if (cost > MAX_LINES) {
      flush();
      let remaining = line;
      while (remaining.length > MAX_CHARS) {
        chunks.push(remaining.slice(0, MAX_CHARS));
        remaining = remaining.slice(MAX_CHARS);
      }
      if (remaining.length > 0) {
        current = [remaining];
        currentLines = lineCost(remaining);
      }
      continue;
    }
    if (current.length > 0 && currentLines + cost > MAX_LINES) {
      flush();
    }
    current.push(line);
    currentLines += cost;
  }
  flush();

  return chunks.filter((c) => c.length > 0);
}

function plainLength(html: string): number {
  return html.replace(/<[^>]*>/g, "").length;
}

/** Strips <img> and <video> tags from HTML so media doesn't duplicate when a dedicated image/video slide exists. */
export function stripMediaFromHtml(html: string): string {
  return html.replace(/<img\b[^>]*\/?>/gi, "").replace(/<video\b[^>]*>[\s\S]*?<\/video>/gi, "");
}

/**
 * Splits an HTML fragment into slide-sized chunks at top-level block
 * boundaries, keeping tags intact. Consecutive blocks are merged until the
 * estimated rendered line count exceeds MAX_LINES.
 *
 * Whitespace is preserved as-is — empty <p>, <br> runs and &nbsp; blocks are
 * never stripped — but they now count toward the budget so blank-line spam
 * paginates onto its own slide instead of pushing content out of the card.
 */
export function chunkHtmlByBlocks(html: string): string[] {
  if (!isHtml(html)) return [html];

  const rawBlocks = splitTopLevelBlocks(html);
  if (rawBlocks.length === 0) return [html];

  // Expand any single block taller than a slide (e.g. <p>a<br><br>...b</p>)
  // so it paginates instead of overflowing one card.
  const blocks = rawBlocks.flatMap(splitOversizedBlock);
  if (blocks.length <= 1) return blocks;

  const chunks: string[] = [];
  let acc = "";
  let accLines = 0;

  for (const block of blocks) {
    const blockLines = blockLineCost(block);

    if (acc.length > 0 && accLines + blockLines > MAX_LINES) {
      chunks.push(acc);
      acc = block;
      accLines = blockLines;
    } else {
      acc += block;
      accLines += blockLines;
    }
  }

  if (acc) chunks.push(acc);

  return chunks;
}

export function splitTopLevelBlocks(html: string): string[] {
  const n = html.length;
  const rawBlocks: string[] = [];
  let current = "";
  let depth = 0;
  let i = 0;

  while (i < n) {
    if (html[i] === "<") {
      const end = html.indexOf(">", i);
      if (end === -1) {
        current += html.slice(i);
        break;
      }
      const tag = html.slice(i, end + 1);
      const isClosing = tag.startsWith("</");
      const isSelfClose =
        tag.endsWith("/>") ||
        /^(?:<\s*(?:br|hr|img|input|meta|link)\b)/i.test(tag);
      const nameMatch = tag.match(/<\/?\s*([a-zA-Z0-9]+)/);
      const name = nameMatch ? nameMatch[1].toLowerCase() : "";
      const isBlock = BLOCK_TAGS.has(name);

      current += tag;

      if (!isClosing && !isSelfClose) depth += 1;
      else if (isClosing) depth = Math.max(0, depth - 1);

      if (depth === 0 && isClosing && isBlock) {
        if (current.trim().length > 0) {
          rawBlocks.push(current.trim());
          current = "";
        }
      }

      i = end + 1;
    } else {
      const next = html.indexOf("<", i);
      current += next === -1 ? html.slice(i) : html.slice(i, next);
      i = next === -1 ? n : next;
    }
  }

  if (current.trim().length > 0) rawBlocks.push(current.trim());
  return rawBlocks;
}

/**
 * Splits a single oversized block on <br> boundaries (or unwraps a container
 * with multiple inner blocks), preserving tags. Returns [block] when it fits
 * or cannot be safely split — the caller isolates it on its own slide and the
 * card's inner scroll handles the remainder.
 */
function splitOversizedBlock(block: string): string[] {
  if (blockLineCost(block) <= MAX_LINES) return [block];

  const outer = block.match(/^(\s*<([a-zA-Z0-9]+)(\s[^>]*)?>)([\s\S]*)(<\/\2\s*>\s*)$/i);
  if (outer) {
    const tag = outer[2].toLowerCase();
    const open = outer[1];
    const inner = outer[4];
    const close = outer[5];

    // Container with multiple inner blocks (<div><p>..<p>..</div>): unwrap.
    if (["div", "section", "article", "blockquote", "ul", "ol"].includes(tag)) {
      const innerBlocks = splitTopLevelBlocks(inner);
      if (innerBlocks.length > 1) return innerBlocks.flatMap(splitOversizedBlock);
    }

    // <br>-heavy block (<p>a<br><br>b</p>): repack inner segments.
    if (/<br\s*\/?>/i.test(inner)) {
      const parts = inner.split(/(<br\s*\/?>)/i);
      const subs: string[] = [];
      let cur = "";
      let curLines = marginCostForTag(tag);
      const costOfText = (t: string): number => {
        const d = t
          .replace(/<[^>]*>/g, "")
          .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
          .trim();
        if (d.length === 0) return 0;
        return Math.ceil(d.replace(/\n/g, "").length / CHARS_PER_LINE) + (d.match(/\n/g) || []).length;
      };
      for (const part of parts) {
        const isBr = /^<br\s*\/?>$/i.test(part);
        const cost = isBr ? 1 : costOfText(part);
        if (cur.length > 0 && curLines + cost > MAX_LINES) {
          subs.push(`${open}${cur}${close}`);
          cur = "";
          curLines = marginCostForTag(tag);
        }
        cur += part;
        curLines += cost;
      }
      if (cur.length > 0 || subs.length === 0) subs.push(`${open}${cur}${close}`);
      if (subs.length > 1) return subs;
    }
  }

  return [block];
}
