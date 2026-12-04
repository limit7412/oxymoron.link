import { describe, expect, it } from "vitest";
import { plain } from "../../src/portfolio/models";
import type { MdSection } from "../../src/readme/models";
import { parseInline, parseMarkdown } from "../../src/readme/parser";
import { CV_README, PROFILE_README } from "./fixture";

function section(root: MdSection, ...titles: string[]): MdSection {
  let current = root;
  for (const title of titles) {
    const child = current.children.find((candidate) => candidate.title === title);
    if (!child) throw new Error(`見出し ${title} が無い`);
    current = child;
  }
  return current;
}

describe("parseMarkdown の見出し", () => {
  it("見出しの深さに従って木になる", () => {
    const root = parseMarkdown(CV_README);
    const career = section(root, "職務経歴書", "職務経歴");
    expect(career.children.map((child) => child.title)).toEqual([
      "2022/09 - : 株式会社サンプル",
      "2017/04 - 2019/04 : 見本株式会社",
    ]);
    expect(career.children[0]?.children.map((child) => child.title)).toEqual([
      "2023/10 - : アプリ開発",
      "2022/09 - 2023/09 : イベント用バックエンド",
    ]);
  });

  it("深い見出しのあとの浅い見出しは、上の階層へ戻る", () => {
    const root = parseMarkdown("## a\n#### b\n### c\n## d");
    expect(root.children.map((child) => child.title)).toEqual(["a", "d"]);
    expect(root.children[0]?.children.map((child) => child.title)).toEqual(["b", "c"]);
  });
});

describe("parseMarkdown の箇条書き", () => {
  it("字下げに従って入れ子になる", () => {
    const skills = section(parseMarkdown(CV_README), "職務経歴書", "スキル/技術スタック", "言語");
    expect(skills.items.map((item) => plain(item.text))).toEqual(["Go", "TypeScript"]);
    const go = skills.items[0];
    expect(go?.children.map((item) => plain(item.text))).toEqual(["web バックエンド"]);
    expect(go?.children[0]?.children.map((item) => plain(item.text))).toEqual(["echo"]);
  });

  it("<details> と <summary> を読み飛ばし、中の箇条書きを残す", () => {
    const repository = section(parseMarkdown(PROFILE_README), "sample-user", "repository");
    expect(repository.items.map((item) => plain(item.text))).toEqual(["Bots", "Other"]);
    expect(repository.items[0]?.children.map((item) => plain(item.text))).toEqual([
      "alpha_bot",
      "（更新/運用停止）beta_bot",
    ]);
  });

  it("<details> を挟んで字下げが深くなった項目も、直前の浅い項目の子になる", () => {
    const other = section(parseMarkdown(PROFILE_README), "sample-user", "other");
    const blog = other.items[0];
    expect(blog?.children.map((item) => plain(item.text))).toEqual(["first-blog", "second-blog"]);
    expect(blog?.children[0]?.children.map((item) => plain(item.text))).toEqual([
      "記事 1",
      "記事 2",
    ]);
  });

  it("見出しをまたいで入れ子を持ち越さない", () => {
    const root = parseMarkdown("## a\n  - x\n## b\n    - y");
    expect(root.children[1]?.items.map((item) => plain(item.text))).toEqual(["y"]);
  });
});

describe("parseMarkdown の表", () => {
  it("見出しの行と区切りの行を除き、本体の行をセルの並びとして読む", () => {
    const basic = section(parseMarkdown(CV_README), "職務経歴書", "基本情報");
    expect(basic.rows.map((row) => row.map(plain))).toEqual([
      ["name", "見本 太郎/sample"],
      ["birthdate", "1900/01"],
      ["Location", "架空県 見本市"],
      ["github", "sample"],
      ["twitter", "@sample"],
      ["phone", "000-0000-0000"],
    ]);
  });
});

describe("parseMarkdown が捨てるもの", () => {
  it("画像、バッジ、HTML コメント、段落の文は木に入らない", () => {
    const root = parseMarkdown(PROFILE_README);
    const text = JSON.stringify(root);
    expect(text).not.toContain("badge.svg");
    expect(text).not.toContain("articles.svg");
    expect(text).not.toContain("hidden");
    expect(section(root, "sample-user").items).toEqual([]);
  });
});

describe("parseInline", () => {
  it("リンクと前後の文を分ける", () => {
    expect(parseInline("C# + [NDMF](https://example.com/ndmf) を使う")).toEqual([
      { text: "C# + " },
      { text: "NDMF", url: "https://example.com/ndmf" },
      { text: " を使う" },
    ]);
  });

  it("素の URL は、それ自体を名前とするリンクとして読む", () => {
    expect(parseInline("https://example.com/a")).toEqual([
      { text: "https://example.com/a", url: "https://example.com/a" },
    ]);
  });

  it("画像だけを包んだリンクは捨てる", () => {
    expect(parseInline("[![x](https://example.com/x.svg)](https://example.com)")).toEqual([]);
  });
});
