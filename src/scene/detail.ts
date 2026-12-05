import type { DetailRow, Embed, Link, Panel, Playback, Pointed } from "../portfolio/models";
import { plain, samePointed } from "../portfolio/models";
import { linksIn } from "../portfolio/panels";
import type { Theme } from "./models";
import { ellipsize, fontOf, type Measure, measureWith, wrap } from "./panel_texture";

// VR の詳細パネルの割り付けと描画（仕様書 2.3）。
//
// 詳細は 1 枚に収まらないことがあるので、ページに分ける。リンク、「再生」、「閉じる」、
// ページ送りは、キャンバスの上の矩形として持ち、光線が当たった位置から何を指しているかを引く。

// キャンバスの大きさ（画素）。横 1.2 m、縦 0.9 m の面に貼るので、1 m が 1280 画素になる。
export const DETAIL_WIDTH = 1536;
export const DETAIL_HEIGHT = 1152;

const PADDING = 56;
const LABEL_SIZE = 30;
const TITLE_SIZE = 52;
// 本文の文字の大きさ。1.4 m の距離で、視角にして 1 度を少し超える。
const BODY_SIZE = 40;
const HEADING_SIZE = 44;
const LINE_PITCH = 54;
const INDENT = 44;
const BUTTON_WIDTH = 220;
const BUTTON_HEIGHT = 84;
const LABEL_BASELINE = PADDING + LABEL_SIZE;
const TITLE_BASELINE = LABEL_BASELINE + 14 + TITLE_SIZE;
const RULE_Y = TITLE_BASELINE + 24;
const BODY_TOP = RULE_Y + 20;
const FOOTER_TOP = DETAIL_HEIGHT - PADDING - BUTTON_HEIGHT;
export const LINES_PER_PAGE = Math.floor((FOOTER_TOP - 12 - BODY_TOP) / LINE_PITCH);
// 1 つの項目を折り返す行数の上限。
const MAX_WRAP = 4;

// 積んでいないリンクと、積んであるリンクの頭に付ける印。
const MARK_ADD = "＋ ";
const MARK_QUEUED = "✓ ";
const BULLET = "・";
// 埋め込みの行の頭に付ける印。選ぶと起きることを表すので、再生を頼んであるあいだは「停止」になる。
const MARK_PLAY = "▶ 再生　";
const MARK_STOP = "■ 停止　";
// 再生の進み具合を、埋め込みの行の右に添える語。
const PLAYBACK_NOTE = { requested: "読み込み中", playing: "再生中", failed: "再生できなかった" };

// 割り付けた 1 行。link があれば、その行はリンクとして選べる。
// play があれば、その行は埋め込みの「再生」か「停止」として選べる。
export interface DetailLine {
  readonly text: string;
  readonly style: "heading" | "subheading" | "item" | "space";
  readonly indent: number;
  readonly note?: string;
  readonly link?: Link;
  readonly play?: Embed;
}

// キャンバスの上の、選べる矩形。
export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly target: Pointed;
}

export interface DetailLayout {
  readonly label: string;
  readonly title: string;
  readonly lines: readonly DetailLine[];
  readonly page: number;
  readonly pages: number;
  readonly regions: readonly Region[];
}

// 詳細の全体を、行の並びへ割り付ける。
//
// 埋め込みは、選びやすいよう本文より前に 1 つ 1 行で並べる。
// リンクが 1 つだけの項目は、その項目の行そのものをリンクにする。
// 2 つ以上ある項目は、文のあとにリンクを 1 つ 1 行で並べる。
export function flowDetail(
  panel: Panel,
  later: readonly Link[],
  playback: Playback | undefined,
  theme: Theme,
  measure: Measure,
): DetailLine[] {
  const queued = new Set(later.map((link) => link.url));
  const mark = (link: Link) => (queued.has(link.url) ? MARK_QUEUED : MARK_ADD);
  const lines: DetailLine[] = [];

  const playFont = fontOf(theme, BODY_SIZE);
  for (const embed of panel.embeds) {
    const status = playback?.embed.id === embed.id ? playback.status : undefined;
    const note = status ? PLAYBACK_NOTE[status] : undefined;
    const lead = status === undefined || status === "failed" ? MARK_PLAY : MARK_STOP;
    const noteWidth = note ? measure(note, fontOf(theme, LABEL_SIZE)) + 24 : 0;
    const width = DETAIL_WIDTH - PADDING * 2 - noteWidth;
    lines.push({
      text: ellipsize(lead + embed.title, width, playFont, measure),
      style: "item",
      indent: 0,
      ...(note ? { note } : {}),
      play: embed,
    });
  }
  if (lines.length > 0) lines.push({ text: "", style: "space", indent: 0 });

  for (const row of panel.detail) {
    const { style, indent, bold, size } = styleOf(row);
    const font = fontOf(theme, size, bold);
    const width = DETAIL_WIDTH - PADDING * 2 - indent;
    const links = linksIn(row.text);
    const single = links.length === 1 ? links[0] : undefined;
    const note = row.kind === "heading" ? [row.note, row.stopped ? "運用停止" : ""] : [];
    const noteText = note.filter(Boolean).join("　");

    const afterSpace = lines[lines.length - 1]?.style === "space";
    if (row.kind === "heading" && row.level === 1 && lines.length > 0 && !afterSpace) {
      lines.push({ text: "", style: "space", indent: 0 });
    }
    const lead = single ? mark(single) : row.kind === "item" ? BULLET : "";
    const noteWidth = noteText ? measure(noteText, fontOf(theme, LABEL_SIZE)) + 24 : 0;
    wrap(lead + plain(row.text), width - noteWidth, font, measure, MAX_WRAP).forEach(
      (text, index) => {
        lines.push({
          text,
          style,
          indent,
          ...(index === 0 && noteText ? { note: noteText } : {}),
          ...(single ? { link: single } : {}),
        });
      },
    );
    if (links.length > 1) {
      const linkFont = fontOf(theme, BODY_SIZE);
      for (const link of links) {
        const text = ellipsize(mark(link) + link.label, width - INDENT, linkFont, measure);
        lines.push({ text, style: "item", indent: indent + INDENT, link });
      }
    }
  }
  return lines;
}

function styleOf(row: DetailRow): {
  style: DetailLine["style"];
  indent: number;
  bold: boolean;
  size: number;
} {
  if (row.kind === "item") {
    return { style: "item", indent: row.depth * INDENT, bold: false, size: BODY_SIZE };
  }
  if (row.level === 1) return { style: "heading", indent: 0, bold: true, size: HEADING_SIZE };
  return { style: "subheading", indent: 0, bold: true, size: BODY_SIZE };
}

// 行の並びをページへ分ける。
//
// ページの頭に来た空きの行は捨てる。ページの末尾に来た見出しは、続く本文と離れないよう
// 次のページへ送る。
export function paginate(lines: readonly DetailLine[]): DetailLine[][] {
  const pages: DetailLine[][] = [];
  let page: DetailLine[] = [];
  for (const line of lines) {
    if (page.length === 0 && line.style === "space") continue;
    page.push(line);
    if (page.length < LINES_PER_PAGE) continue;
    const carried: DetailLine[] = [];
    while (page.length > 1 && page[page.length - 1]?.style !== "item") {
      carried.unshift(page.pop() as DetailLine);
    }
    pages.push(page);
    page = carried.filter((candidate, index) => index > 0 || candidate.style !== "space");
  }
  if (page.length > 0 || pages.length === 0) pages.push(page);
  return pages;
}

// 指定したページの割り付けを作る。ページの番号が末尾を超えていれば、末尾のページにする。
export function layoutDetail(
  panel: Panel,
  later: readonly Link[],
  playback: Playback | undefined,
  requested: number,
  theme: Theme,
  measure: Measure,
): DetailLayout {
  const pages = paginate(flowDetail(panel, later, playback, theme, measure));
  const page = Math.min(Math.max(requested, 0), pages.length - 1);
  const lines = pages[page] ?? [];

  const regions: Region[] = [
    {
      x: DETAIL_WIDTH - PADDING - BUTTON_WIDTH,
      y: PADDING,
      width: BUTTON_WIDTH,
      height: BUTTON_HEIGHT,
      target: { kind: "close" },
    },
  ];
  lines.forEach((line, index) => {
    const target: Pointed | undefined = line.play
      ? { kind: "play", embed: line.play }
      : line.link
        ? { kind: "link", link: line.link }
        : undefined;
    if (!target) return;
    regions.push({
      x: PADDING,
      y: BODY_TOP + index * LINE_PITCH,
      width: DETAIL_WIDTH - PADDING * 2,
      height: LINE_PITCH,
      target,
    });
  });
  // 進めないページへの操作は出さない。ページの番号を持つ側は、末尾のページを知らない。
  if (page > 0) {
    regions.push({ ...footerButton(PADDING), target: { kind: "scroll", delta: -1 } });
  }
  if (page < pages.length - 1) {
    regions.push({
      ...footerButton(DETAIL_WIDTH - PADDING - BUTTON_WIDTH),
      target: { kind: "scroll", delta: 1 },
    });
  }

  // 映像は VR の中に描けないので、再生で起きることを先に伝える。
  const hints = [
    panel.links.length > 0 ? "リンクを選ぶと「あとで開く」に積む" : "",
    panel.embeds.length > 0 ? "「再生」は音だけが鳴る" : "",
  ].filter(Boolean);
  return {
    label: [panel.label, hints.join("。")].filter(Boolean).join("　"),
    title: panel.title,
    lines,
    page,
    pages: pages.length,
    regions,
  };
}

function footerButton(x: number): Omit<Region, "target"> {
  return { x, y: FOOTER_TOP, width: BUTTON_WIDTH, height: BUTTON_HEIGHT };
}

// 面の上の位置から、指しているものを引く。u と v は 0 から 1 で、v は下が 0 である。
// 選べる矩形の外は、詳細パネルの操作の無い部分として返す。
export function pointedAt(layout: DetailLayout, u: number, v: number): Pointed {
  const x = u * DETAIL_WIDTH;
  const y = (1 - v) * DETAIL_HEIGHT;
  const region = layout.regions.find(
    (candidate) =>
      x >= candidate.x &&
      x < candidate.x + candidate.width &&
      y >= candidate.y &&
      y < candidate.y + candidate.height,
  );
  return region ? region.target : { kind: "detail" };
}

// 詳細パネルを描く。pointed が選べる矩形を指していれば、その矩形を強調する。
export function paintDetail(
  context: CanvasRenderingContext2D,
  layout: DetailLayout,
  theme: Theme,
  pointed: Pointed | undefined,
): void {
  const { palette } = theme;
  const measure = measureWith(context);
  const width = DETAIL_WIDTH - PADDING * 2;

  context.fillStyle = palette.face;
  context.fillRect(0, 0, DETAIL_WIDTH, DETAIL_HEIGHT);
  context.strokeStyle = palette.active;
  context.lineWidth = 6;
  context.strokeRect(3, 3, DETAIL_WIDTH - 6, DETAIL_HEIGHT - 6);

  for (const region of layout.regions) {
    if (!samePointed(region.target, pointed)) continue;
    context.fillStyle = palette.faceFocused;
    context.fillRect(region.x, region.y, region.width, region.height);
  }

  context.textBaseline = "alphabetic";
  context.textAlign = "left";
  context.font = fontOf(theme, LABEL_SIZE);
  context.fillStyle = palette.muted;
  context.fillText(layout.label, PADDING, LABEL_BASELINE);

  const titleFont = fontOf(theme, TITLE_SIZE, true);
  context.font = titleFont;
  context.fillStyle = palette.text;
  const titleWidth = width - BUTTON_WIDTH - 24;
  context.fillText(
    ellipsize(layout.title, titleWidth, titleFont, measure),
    PADDING,
    TITLE_BASELINE,
  );

  context.fillStyle = palette.trace;
  context.fillRect(PADDING, RULE_Y, width, 3);

  layout.lines.forEach((line, index) => {
    if (line.style === "space") return;
    const baseline = BODY_TOP + index * LINE_PITCH + BODY_SIZE;
    const heading = line.style === "heading";
    context.font = fontOf(theme, heading ? HEADING_SIZE : BODY_SIZE, line.style !== "item");
    context.fillStyle =
      line.link || line.play ? palette.active : heading ? palette.head : palette.text;
    context.fillText(line.text, PADDING + line.indent, baseline);
    if (line.note) {
      const at = PADDING + line.indent + context.measureText(line.text).width + 24;
      context.font = fontOf(theme, LABEL_SIZE);
      context.fillStyle = palette.muted;
      context.fillText(line.note, at, baseline);
    }
  });

  for (const region of layout.regions) {
    const label = buttonLabel(region.target);
    if (!label) continue;
    context.strokeStyle = palette.trace;
    context.lineWidth = 3;
    context.strokeRect(region.x, region.y, region.width, region.height);
    context.font = fontOf(theme, BODY_SIZE);
    context.fillStyle = palette.text;
    context.textAlign = "center";
    context.fillText(label, region.x + region.width / 2, region.y + region.height / 2 + 14);
    context.textAlign = "left";
  }

  if (layout.pages > 1) {
    context.font = fontOf(theme, BODY_SIZE);
    context.fillStyle = palette.muted;
    context.textAlign = "center";
    context.fillText(
      `${layout.page + 1} / ${layout.pages}`,
      DETAIL_WIDTH / 2,
      FOOTER_TOP + BUTTON_HEIGHT / 2 + 14,
    );
    context.textAlign = "left";
  }
}

function buttonLabel(target: Pointed): string | undefined {
  if (target.kind === "close") return "閉じる";
  if (target.kind === "scroll") return target.delta < 0 ? "前へ" : "次へ";
  return undefined;
}
