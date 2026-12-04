import type { FaceLine, Panel } from "../portfolio/models";
import type { Theme } from "./models";

// パネルの面をキャンバスに描く（仕様書 4.5）。
//
// 文字は端末のフォントで描くので、幅は端末ごとに変わる。折り返しと省略は、
// 実測した幅で決める（仕様書のリスク R-5）。幅の測り方は引数で受け取り、
// 割り付けの計算をキャンバス無しで確かめられるようにしてある。

// 文字列の幅（画素）を返す。font は CSS の font の書き方である。
export type Measure = (text: string, font: string) => number;

// 面のキャンバスの大きさ（画素）。横 0.8 m、縦 0.6 m の面に貼るので、1 m が 1280 画素になる。
export const FACE_WIDTH = 1024;
export const FACE_HEIGHT = 768;

const PADDING = 44;
const LABEL_SIZE = 34;
const TITLE_SIZE = 60;
// 本文の文字の大きさ。52 画素は面の上で約 4 cm にあたる（仕様書 4.5 の下限）。
const BODY_SIZE = 52;
const NOTE_SIZE = 36;
const LINE_PITCH = 66;
const LABEL_BASELINE = PADDING + LABEL_SIZE;
const TITLE_BASELINE = LABEL_BASELINE + 16 + TITLE_SIZE;
const RULE_Y = TITLE_BASELINE + 26;
const BODY_TOP = RULE_Y + 12;
const NOTE_GAP = 24;

const ELLIPSIS = "…";
// 行の頭に置かない字。前の行の末尾へ付ける。
const NO_LINE_START = "、。，．）」』】";

export function fontOf(theme: Theme, size: number, bold = false): string {
  return `${bold ? "bold " : ""}${size}px ${theme.font}`;
}

// 幅に収まるよう、末尾を省略する。
export function ellipsize(text: string, width: number, font: string, measure: Measure): string {
  if (measure(text, font) <= width) return text;
  const chars = [...text];
  while (chars.length > 0 && measure(chars.join("") + ELLIPSIS, font) > width) chars.pop();
  return chars.join("").trimEnd() + ELLIPSIS;
}

// 幅に収まるよう折り返す。maxLines を超える分は捨て、最後の行の末尾を省略にする。
//
// 英数字の続きは途中で切らない。それ以外の字は、どこでも切れるものとして扱う。
export function wrap(
  text: string,
  width: number,
  font: string,
  measure: Measure,
  maxLines: number,
): string[] {
  if (maxLines <= 0) return [];
  const lines: string[] = [];
  let line = "";
  for (const unit of units(text, width, font, measure)) {
    if (line === "" && unit.trim() === "") continue;
    const fits = measure(line + unit, font) <= width;
    if (fits || line === "" || NO_LINE_START.includes(unit)) {
      line += unit;
      continue;
    }
    lines.push(line.trimEnd());
    line = unit.trim() === "" ? "" : unit;
  }
  if (line !== "") lines.push(line.trimEnd());
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1] ?? "";
  kept[maxLines - 1] = ellipsize(last + ELLIPSIS, width, font, measure);
  return kept;
}

// 折り返しの単位へ分ける。幅を超える単位は、1 字ずつに分け直す。
function units(text: string, width: number, font: string, measure: Measure): string[] {
  const found = text.match(/[A-Za-z0-9_@#.+:'-]+|[\s\S]/gu) ?? [];
  return found.flatMap((unit) => (measure(unit, font) > width ? [...unit] : [unit]));
}

export function measureWith(context: CanvasRenderingContext2D): Measure {
  return (text, font) => {
    context.font = font;
    return context.measureText(text).width;
  };
}

// パネルの面を描く。focused は、指しているか開いているときに真にする。
export function paintFace(
  context: CanvasRenderingContext2D,
  panel: Panel,
  theme: Theme,
  focused: boolean,
): void {
  const { palette } = theme;
  const measure = measureWith(context);
  const width = FACE_WIDTH - PADDING * 2;

  context.fillStyle = focused ? palette.faceFocused : palette.face;
  context.fillRect(0, 0, FACE_WIDTH, FACE_HEIGHT);
  context.textBaseline = "alphabetic";
  context.textAlign = "left";

  context.font = fontOf(theme, LABEL_SIZE);
  context.fillStyle = palette.muted;
  context.fillText(panel.label, PADDING, LABEL_BASELINE);

  const titleFont = fontOf(theme, TITLE_SIZE, true);
  context.font = titleFont;
  context.fillStyle = palette.text;
  context.fillText(ellipsize(panel.title, width, titleFont, measure), PADDING, TITLE_BASELINE);

  context.fillStyle = focused ? palette.active : palette.trace;
  context.fillRect(PADDING, RULE_Y, width, 3);

  const capacity = Math.floor((FACE_HEIGHT - BODY_TOP - PADDING / 2) / LINE_PITCH);
  let row = 0;
  for (const line of panel.face) {
    if (row >= capacity) break;
    row += paintLine(context, line, theme, measure, row, capacity - row);
  }
}

// 面の 1 行を描き、使った行数を返す。
function paintLine(
  context: CanvasRenderingContext2D,
  line: FaceLine,
  theme: Theme,
  measure: Measure,
  row: number,
  remaining: number,
): number {
  const { palette } = theme;
  const width = FACE_WIDTH - PADDING * 2;
  const baseline = BODY_TOP + row * LINE_PITCH + BODY_SIZE;
  const font = fontOf(theme, BODY_SIZE, line.tone === "head");
  const color = { head: palette.head, body: palette.text, muted: palette.muted }[line.tone];

  let room = width;
  if (line.note) {
    const noteFont = fontOf(theme, NOTE_SIZE);
    const noteWidth = measure(line.note, noteFont);
    context.font = noteFont;
    context.fillStyle = palette.muted;
    context.textAlign = "right";
    context.fillText(line.note, PADDING + width, baseline);
    context.textAlign = "left";
    room -= noteWidth + NOTE_GAP;
  }

  const texts = line.wrap
    ? wrap(line.text, room, font, measure, remaining)
    : [ellipsize(line.text, room, font, measure)];
  context.font = font;
  context.fillStyle = color;
  texts.forEach((text, index) => {
    context.fillText(text, PADDING, baseline + index * LINE_PITCH);
  });
  return texts.length;
}
