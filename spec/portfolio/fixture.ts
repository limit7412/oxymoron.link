import type { Profile } from "../../src/portfolio/models";

// テストに使う Profile。架空の内容である。
export const PROFILE: Profile = {
  name: "見本 太郎",
  accounts: [
    { name: "github", url: "https://github.example.com/sample" },
    { name: "zenn", url: "https://zenn.example.com/sample" },
  ],
  skills: [
    {
      name: "言語",
      items: [
        { text: [{ text: "Go" }], children: [{ text: [{ text: "echo" }], children: [] }] },
        { text: [{ text: "TypeScript" }], children: [] },
      ],
    },
  ],
  career: [
    {
      period: "2022/09 -",
      name: "株式会社サンプル",
      projects: [
        {
          period: "2023/10 -",
          name: "アプリ開発",
          body: [
            {
              text: [{ text: "登壇スライド", url: "https://slides.example.com/1" }],
              children: [],
            },
          ],
        },
      ],
    },
  ],
  categories: [
    {
      name: "Bots",
      works: [
        {
          name: "alpha_bot",
          url: "https://example.com/alpha_bot",
          status: "active",
          description: [{ text: "通知をまとめる bot" }],
          stack: [[{ text: "Lambda + " }, { text: "SomeLib", url: "https://example.com/somelib" }]],
        },
        { name: "beta_bot", url: "https://example.com/beta_bot", status: "stopped", stack: [] },
      ],
    },
    { name: "Other", works: [{ name: "sample-XXX", status: "active", stack: [] }] },
  ],
  articles: [
    {
      name: "first-blog",
      articles: [
        { label: "記事 1", url: "https://blog.example.com/1" },
        { label: '記事 <2> & "3"', url: "https://blog.example.com/2?a=1&b=2" },
      ],
    },
  ],
  tracks: [{ title: "見本の曲 <1>", channel: "見本チャンネル", youtubeId: "abcDEF_-123" }],
};
