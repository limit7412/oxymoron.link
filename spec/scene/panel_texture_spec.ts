import { describe, expect, it } from "vitest";
import { ellipsize, type Measure, wrap } from "../../src/scene/panel_texture";

// 幅を字数で測る。半角の英数字と記号は 1、それ以外は 2 とする。
const measure: Measure = (text) =>
  [...text].reduce((width, char) => width + (/[ -~]/.test(char) ? 1 : 2), 0);
const FONT = "";

describe("ellipsize", () => {
  it("収まる文はそのまま返す", () => {
    expect(ellipsize("abc", 3, FONT, measure)).toBe("abc");
  });

  it("収まらない文は、省略の印を含めて幅に収める", () => {
    const result = ellipsize("abcdefgh", 5, FONT, measure);
    expect(result).toBe("abc…");
    expect(measure(result, FONT)).toBeLessThanOrEqual(5);
  });
});

describe("wrap", () => {
  it("収まる文は 1 行で返す", () => {
    expect(wrap("abc def", 10, FONT, measure, 3)).toEqual(["abc def"]);
  });

  it("日本語の文は、幅に収まるところで折り返す", () => {
    expect(wrap("あいうえおかきく", 6, FONT, measure, 3)).toEqual(["あいう", "えおか", "きく"]);
  });

  it("英数字の続きは途中で切らない", () => {
    expect(wrap("Golang、TypeScript、Bash", 12, FONT, measure, 3)).toEqual([
      "Golang、",
      "TypeScript、",
      "Bash",
    ]);
  });

  it("幅を超える英数字の続きは、1 字ずつに分けて折り返す", () => {
    expect(wrap("abcdefghij", 4, FONT, measure, 3)).toEqual(["abcd", "efgh", "ij"]);
  });

  it("読点は行の頭に置かず、前の行の末尾へ付ける", () => {
    expect(wrap("あいう、えお", 6, FONT, measure, 3)).toEqual(["あいう、", "えお"]);
  });

  it("行数の上限を超える分は捨て、最後の行を省略にする", () => {
    const lines = wrap("あいうえおかきくけこ", 6, FONT, measure, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]?.endsWith("…")).toBe(true);
    expect(measure(lines[1] ?? "", FONT)).toBeLessThanOrEqual(6);
  });

  it("折り返した行の頭に空白を残さない", () => {
    expect(wrap("abc def", 4, FONT, measure, 3)).toEqual(["abc", "def"]);
  });
});
