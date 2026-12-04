import { describe, expect, it } from "vitest";
import type { Profile, Work } from "../../src/portfolio/models";
import { buildPanels, FACE_LINES } from "../../src/portfolio/panels";
import { PROFILE } from "./fixture";

function works(count: number): Work[] {
  return Array.from({ length: count }, (_, index) => ({
    name: `work-${index + 1}`,
    status: "active" as const,
    stack: [],
  }));
}

describe("buildPanels の並び", () => {
  it("自己紹介、スキル、経歴、作品（分類ごと）、記事、楽曲の順に並べる", () => {
    const panels = buildPanels(PROFILE);
    expect(panels.map((panel) => [panel.id, panel.kind, panel.title])).toEqual([
      ["about", "about", "見本 太郎"],
      ["skills", "skills", "スキル"],
      ["career", "career", "経歴"],
      ["works-1", "works", "Bots"],
      ["works-2", "works", "Other"],
      ["articles", "articles", "ブログ"],
      ["music", "music", "元ネタ"],
    ]);
  });

  it("正面に自己紹介、左へスキルと経歴、右へ作品、記事、楽曲を置く", () => {
    const panels = buildPanels(PROFILE);
    expect(panels.map((panel) => panel.hint.slot)).toEqual([0, -1, -2, 1, 2, 3, 4]);
    expect(panels[0]?.hint.emphasis).toBe("primary");
  });

  it("分類が増えると、作品のパネルが増え、記事はその右へ動く", () => {
    const profile: Profile = {
      ...PROFILE,
      categories: [...PROFILE.categories, { name: "New", works: works(1) }],
    };
    const panels = buildPanels(profile);
    expect(panels.filter((panel) => panel.kind === "works").map((panel) => panel.title)).toEqual([
      "Bots",
      "Other",
      "New",
    ]);
    expect(panels.find((panel) => panel.id === "articles")?.hint.slot).toBe(4);
  });

  it("分類が減ると、作品のパネルも減る", () => {
    const profile: Profile = { ...PROFILE, categories: PROFILE.categories.slice(0, 1) };
    const panels = buildPanels(profile);
    expect(panels.filter((panel) => panel.kind === "works")).toHaveLength(1);
    expect(panels.find((panel) => panel.id === "articles")?.hint.slot).toBe(2);
  });

  it("記事が無ければ、記事のパネルを作らない", () => {
    const panels = buildPanels({ ...PROFILE, articles: [] });
    expect(panels.some((panel) => panel.kind === "articles")).toBe(false);
    // 楽曲は、記事が空いた位置へ詰める。
    expect(panels.find((panel) => panel.id === "music")?.hint.slot).toBe(3);
  });

  it("楽曲が無ければ、楽曲のパネルを作らない", () => {
    const panels = buildPanels({ ...PROFILE, tracks: [] });
    expect(panels.some((panel) => panel.kind === "music")).toBe(false);
  });
});

describe("buildPanels の楽曲", () => {
  const music = buildPanels(PROFILE).find((panel) => panel.id === "music");

  it("題を、視聴ページへのリンクにする", () => {
    expect(music?.links).toEqual([
      { label: "見本の曲 <1>", url: "https://www.youtube.com/watch?v=abcDEF_-123" },
    ]);
  });

  it("埋め込みを持つ", () => {
    expect(music?.embeds).toEqual([{ kind: "youtube", id: "abcDEF_-123", title: "見本の曲 <1>" }]);
  });

  it("ほかのパネルは、埋め込みを持たない", () => {
    for (const panel of buildPanels(PROFILE)) {
      if (panel.id !== "music") expect(panel.embeds).toEqual([]);
    }
  });
});

describe("buildPanels の面", () => {
  it("作品の面には名前を出し、運用を止めた作品には印を付ける", () => {
    const bots = buildPanels(PROFILE).find((panel) => panel.id === "works-1");
    expect(bots?.face).toEqual([
      { text: "alpha_bot", tone: "body" },
      { text: "beta_bot", tone: "muted", note: "運用停止" },
    ]);
  });

  it("面に収まらない件数の分類は、先頭の数件と残りの件数を出す", () => {
    const profile: Profile = { ...PROFILE, categories: [{ name: "Many", works: works(12) }] };
    const face = buildPanels(profile).find((panel) => panel.id === "works-1")?.face ?? [];
    expect(face).toHaveLength(FACE_LINES);
    expect(face[FACE_LINES - 2]?.text).toBe(`work-${FACE_LINES - 1}`);
    expect(face[FACE_LINES - 1]).toEqual({ text: "ほか 5 件", tone: "muted" });
  });

  it("記事の面には、掲載先の名前と件数を出す", () => {
    const articles = buildPanels(PROFILE).find((panel) => panel.id === "articles");
    expect(articles?.face).toEqual([{ text: "first-blog", tone: "body", note: "2 件" }]);
  });

  it("経歴の面には、会社名と期間、案件名を出す", () => {
    const career = buildPanels(PROFILE).find((panel) => panel.id === "career");
    expect(career?.face).toEqual([
      { text: "株式会社サンプル", tone: "head", note: "2022/09 -" },
      { text: "アプリ開発", tone: "body" },
    ]);
  });
});

describe("buildPanels の詳細とリンク", () => {
  it("作品の詳細には、説明、使用技術、リンク、運用状態が入る", () => {
    const bots = buildPanels(PROFILE).find((panel) => panel.id === "works-1");
    expect(bots?.detail).toEqual([
      {
        kind: "heading",
        level: 1,
        text: [{ text: "alpha_bot", url: "https://example.com/alpha_bot" }],
      },
      { kind: "item", depth: 0, text: [{ text: "通知をまとめる bot" }] },
      {
        kind: "item",
        depth: 0,
        text: [{ text: "Lambda + " }, { text: "SomeLib", url: "https://example.com/somelib" }],
      },
      {
        kind: "heading",
        level: 1,
        text: [{ text: "beta_bot", url: "https://example.com/beta_bot" }],
        stopped: true,
      },
    ]);
  });

  it("スキルの詳細には、下の階層まで入る", () => {
    const skills = buildPanels(PROFILE).find((panel) => panel.id === "skills");
    expect(skills?.detail).toEqual([
      { kind: "heading", level: 1, text: [{ text: "言語" }] },
      { kind: "item", depth: 0, text: [{ text: "Go" }] },
      { kind: "item", depth: 1, text: [{ text: "echo" }] },
      { kind: "item", depth: 0, text: [{ text: "TypeScript" }] },
    ]);
  });

  it("詳細に現れるリンクを、現れた順に集める", () => {
    const bots = buildPanels(PROFILE).find((panel) => panel.id === "works-1");
    expect(bots?.links.map((link) => link.url)).toEqual([
      "https://example.com/alpha_bot",
      "https://example.com/somelib",
      "https://example.com/beta_bot",
    ]);
  });
});
