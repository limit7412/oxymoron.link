import { describe, expect, it } from "vitest";
import { parseMarkdown } from "../../src/readme/parser";
import { buildProfile } from "../../src/readme/usecase";
import { CV_README, PROFILE_README } from "./fixture";

function build(profile = PROFILE_README, curriculumVitae = CV_README) {
  return buildProfile(parseMarkdown(profile), parseMarkdown(curriculumVitae));
}

describe("buildProfile の作品", () => {
  it("分類と作品を、書かれた順に読む", () => {
    const { categories } = build();
    expect(categories.map((category) => category.name)).toEqual(["Bots", "Other"]);
    expect(categories[0]?.works.map((work) => work.name)).toEqual(["alpha_bot", "beta_bot"]);
  });

  it("1 つ目の箇条書きを説明、2 つ目以降を使用技術として読む", () => {
    const work = build().categories[0]?.works[0];
    expect(work).toEqual({
      name: "alpha_bot",
      url: "https://example.com/alpha_bot",
      status: "active",
      description: [{ text: "通知をまとめる bot" }],
      stack: [[{ text: "Lambda + Crystal" }]],
    });
  });

  it("運用停止の接頭を外し、運用状態を停止にする", () => {
    const work = build().categories[0]?.works[1];
    expect(work?.name).toBe("beta_bot");
    expect(work?.status).toBe("stopped");
  });

  it("前置きのある行は、前置きを保ったまま使用技術に入れる", () => {
    const work = build().categories[0]?.works[1];
    expect(work?.stack).toEqual([
      [{ text: "app: Go" }],
      [{ text: "backend: Lambda + " }, { text: "SomeLib", url: "https://example.com/somelib" }],
    ]);
  });

  it("リンクの無い項目は、名前だけの作品として読む", () => {
    const work = build().categories[1]?.works[0];
    expect(work?.name).toBe("sample-XXX");
    expect(work && "url" in work).toBe(false);
    expect(work?.stack).toEqual([]);
  });
});

describe("buildProfile の記事とアカウント", () => {
  it("掲載先ごとに、下にあるリンクを記事として集める", () => {
    expect(build().articles).toEqual([
      {
        name: "first-blog",
        articles: [
          { label: "記事 1", url: "https://blog.example.com/1" },
          { label: "記事 2", url: "https://blog.example.com/2" },
        ],
      },
      {
        name: "second-blog",
        articles: [
          { label: "Publication", url: "https://example.com/publication" },
          { label: "my page", url: "https://example.com/me" },
        ],
      },
    ]);
  });

  it("2 つの README のアカウントをまとめ、同じ名前はプロフィールの URL を使う", () => {
    expect(build().accounts).toEqual([
      { name: "github", url: "http://github.example.com/sample" },
      { name: "twitter", url: "https://twitter.example.com/sample" },
      { name: "qiita", url: "https://qiita.example.com/sample" },
      { name: "docswell", url: "https://docswell.example.com/sample" },
    ]);
  });
});

describe("buildProfile の職務経歴書", () => {
  it("名前を読む", () => {
    expect(build().name).toBe("見本 太郎/sample");
  });

  it("スキルを、区分と階層つきの項目として読む", () => {
    const { skills } = build();
    expect(skills.map((group) => group.name)).toEqual(["言語", "インフラ"]);
    expect(skills[0]?.items[1]).toEqual({
      text: [{ text: "TypeScript" }],
      children: [
        {
          text: [
            { text: "ビューアーの開発", url: "https://blog.example.com/viewer" },
            { text: "（Edge）" },
          ],
          children: [],
        },
      ],
    });
  });

  it("職務経歴を、期間と名前に分けて読む", () => {
    const { career } = build();
    expect(career.map((company) => [company.period, company.name])).toEqual([
      ["2022/09 -", "株式会社サンプル"],
      ["2017/04 - 2019/04", "見本株式会社"],
    ]);
    expect(career[0]?.projects.map((project) => [project.period, project.name])).toEqual([
      ["2023/10 -", "アプリ開発"],
      ["2022/09 - 2023/09", "イベント用バックエンド"],
    ]);
    expect(career[0]?.projects[0]?.body).toEqual([
      { text: [{ text: "サーバーサイド" }], children: [{ text: [{ text: "Go" }], children: [] }] },
    ]);
  });
});

describe("buildProfile が出さない項目", () => {
  it("列挙に無い鍵の値は、Profile のどこにも現れない", () => {
    const text = JSON.stringify(build());
    for (const hidden of [
      "1900/01",
      "架空県",
      "見本市",
      "000-0000-0000",
      "birthdate",
      "Location",
    ]) {
      expect(text).not.toContain(hidden);
    }
  });
});

describe("buildProfile の検証", () => {
  it.each([
    ["### repository", "repository", "limit7412/limit7412"],
    ["### other", "other", "limit7412/limit7412"],
    ["### account", "account", "limit7412/limit7412"],
  ])("プロフィールに %s が無ければ失敗し、文言に見出しの名前が入る", (heading, name, repo) => {
    const broken = PROFILE_README.replace(heading, "### renamed");
    expect(() => build(broken)).toThrow(`${repo} の README の「${name}」: 見出しが見つからない`);
  });

  it.each([
    ["## 基本情報", "基本情報"],
    ["## スキル/技術スタック", "スキル/技術スタック"],
    ["## 職務経歴", "職務経歴"],
  ])("職務経歴書に %s が無ければ失敗し、文言に見出しの名前が入る", (heading, name) => {
    const broken = CV_README.replace(`${heading}\n`, "## renamed\n");
    expect(() => build(PROFILE_README, broken)).toThrow(
      `limit7412/curriculum_vitae の README の「${name}」: 見出しが見つからない`,
    );
  });

  it("作品の分類が 0 件なら失敗する", () => {
    const broken = "### repository\n### other\n### account\n";
    expect(() => build(broken)).toThrow("「repository」: 作品の分類が 1 つも無い");
  });

  it("作品が 0 件の分類があれば失敗し、文言に分類の名前が入る", () => {
    const broken = "### repository\n  - Empty\n### other\n### account\n";
    expect(() => build(broken)).toThrow("分類「Empty」に作品が 1 つも無い");
  });

  it("基本情報に名前が無ければ失敗する", () => {
    const broken = CV_README.replace("|name|見本 太郎/sample|\n", "");
    expect(() => build(PROFILE_README, broken)).toThrow("「基本情報」: name の行が無い");
  });

  it("職務経歴が 0 件なら失敗する", () => {
    const broken = CV_README.slice(0, CV_README.indexOf("### 2022/09"));
    expect(() => build(PROFILE_README, broken)).toThrow("「職務経歴」: 職務経歴が 1 件も無い");
  });

  it("リンクの URL が http: でも https: でもなければ失敗する", () => {
    const broken = PROFILE_README.replace("https://example.com/alpha_bot", "javascript:alert(1)");
    expect(() => build(broken)).toThrow("リンク「alpha_bot」の URL が http: でも https: でもない");
  });

  it("知らない分類と知らない見出しが増えても失敗しない", () => {
    const extended = `${PROFILE_README.replace(
      "### other",
      "  - New Category\n    - [gamma](https://example.com/gamma)\n\n### other",
    )}\n### something new\n  - x\n`;
    expect(build(extended).categories.map((category) => category.name)).toEqual([
      "Bots",
      "Other",
      "New Category",
    ]);
  });

  it("作品に説明や使用技術が無くても失敗しない", () => {
    const bare =
      "### repository\n  - Bots\n    - [alpha](https://example.com/a)\n### other\n### account\n";
    const work = build(bare).categories[0]?.works[0];
    expect(work).toEqual({
      name: "alpha",
      url: "https://example.com/a",
      status: "active",
      stack: [],
    });
  });
});
