import type { RichText, Span } from "../portfolio/models";
import type { MdItem, MdSection } from "./models";

// Markdown を見出しの木へ直す（仕様書 3.3）。
//
// 読むのは見出し、箇条書き、表、リンクだけである。2 つの README が使っている
// 書き方に絞ってあり、Markdown の全体は扱わない。段落の文、バッジや統計の画像、
// HTML コメントは捨てる。<details> と <summary> は行ごと読み飛ばし、中の箇条書きだけを残す。

const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^(\s*)[-*+]\s+(.*)$/;
// 表の、見出しの行と本体を区切る行。
const TABLE_RULE = /^\|?[\s|:-]+\|?$/;

export function parseMarkdown(markdown: string): MdSection {
  const root: MdSection = { level: 0, title: "", items: [], rows: [], children: [] };
  // 根からいまの節までの道筋。
  const path: MdSection[] = [root];
  // いまの節の中で、入れ子の途中にある箇条書き。
  let bullets: { indent: number; item: MdItem }[] = [];

  const lines = markdown.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  for (const raw of lines) {
    // 字下げに全角の空白を使っている行がある。
    const line = raw.replace(/　/g, " ").trimEnd();
    const body = line.trim();
    if (body === "" || body.startsWith("<")) continue;
    const section = path[path.length - 1] as MdSection;

    const heading = HEADING.exec(body);
    if (heading) {
      const level = (heading[1] as string).length;
      while ((path[path.length - 1] as MdSection).level >= level) path.pop();
      const child: MdSection = {
        level,
        title: plainText(parseInline(heading[2] as string)),
        items: [],
        rows: [],
        children: [],
      };
      (path[path.length - 1] as MdSection).children.push(child);
      path.push(child);
      bullets = [];
      continue;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      const indent = (bullet[1] as string).length;
      const item: MdItem = { text: parseInline(bullet[2] as string), children: [] };
      // 自分より字下げの浅い、直近の項目が親になる。
      while (bullets.length > 0 && (bullets[bullets.length - 1]?.indent ?? 0) >= indent) {
        bullets.pop();
      }
      // 画像だけの項目は文が空になる。木に入れず、親にもしない。
      if (item.text.length === 0) continue;
      const parent = bullets[bullets.length - 1];
      (parent ? parent.item.children : section.items).push(item);
      bullets.push({ indent, item });
      continue;
    }

    if (body.startsWith("|")) {
      if (TABLE_RULE.test(body)) {
        // 区切りの直前の行は見出しの行なので、本体から外す。
        section.rows.pop();
      } else {
        section.rows.push(splitCells(body).map(parseInline));
      }
    }
  }
  return root;
}

function splitCells(row: string): string[] {
  return row.replace(/^\|/, "").replace(/\|$/, "").split("|");
}

function plainText(text: RichText): string {
  return text.map((span) => span.text).join("");
}

const IMAGE = /!\[[^\]]*\]\([^)]*\)/g;
const LINK = /\[([^\]]*)\]\(\s*([^)\s]+)[^)]*\)/g;
const BARE_URL = /https?:\/\/[^\s<>]+/g;

// 行の中のリンクを読む。画像と、画像だけを包んだリンクは捨てる。
export function parseInline(source: string): RichText {
  const text = source.replace(IMAGE, "");
  const spans: Span[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    pushPlain(spans, text.slice(last, match.index));
    const label = (match[1] as string).trim();
    if (label !== "") spans.push({ text: label, url: match[2] as string });
    last = match.index + match[0].length;
  }
  pushPlain(spans, text.slice(last));
  return trimSpans(spans);
}

// リンクの記法になっていない文を足す。素の URL は、それ自体を名前とするリンクとして読む。
function pushPlain(spans: Span[], text: string): void {
  let last = 0;
  for (const match of text.matchAll(BARE_URL)) {
    const before = text.slice(last, match.index);
    if (before !== "") spans.push({ text: before });
    spans.push({ text: match[0], url: match[0] });
    last = match.index + match[0].length;
  }
  const rest = text.slice(last);
  if (rest !== "") spans.push({ text: rest });
}

// 先頭と末尾の空白を落とし、空白だけになった部分を除く。
function trimSpans(spans: Span[]): RichText {
  const result = spans.map((span) => ({ ...span, text: span.text.replace(/\s+/g, " ") }));
  const first = result[0];
  if (first) result[0] = { ...first, text: first.text.trimStart() };
  const last = result[result.length - 1];
  if (last) result[result.length - 1] = { ...last, text: last.text.trimEnd() };
  return result.filter((span) => span.text !== "");
}
