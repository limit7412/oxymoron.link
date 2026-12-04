import type { RichText } from "../portfolio/models";

// README のあるリポジトリ。
export interface ReadmeSource {
  readonly owner: string;
  readonly repo: string;
}

// 取得元の設定。README のあるリポジトリは、ここだけに書く（仕様書 3.2）。
export const SOURCES = {
  // プロフィール。リポジトリ一覧、記事、アカウントを読む。
  profile: { owner: "limit7412", repo: "limit7412" },
  // 職務経歴書。基本情報、スキル、職務経歴を読む。
  curriculumVitae: { owner: "limit7412", repo: "curriculum_vitae" },
} as const satisfies Record<string, ReadmeSource>;

// 取得した README。sha は、その版を特定する blob の SHA である。
export interface Readme {
  readonly source: ReadmeSource;
  readonly sha: string;
  readonly markdown: string;
}

// 箇条書きの 1 項目。
export interface MdItem {
  readonly text: RichText;
  readonly children: MdItem[];
}

// 見出しの木の 1 節。根は level が 0 で、title は空である。
//
// items は見出しの直下にある箇条書き、rows は表の本体の行（行ごとのセルの並び）である。
export interface MdSection {
  readonly level: number;
  readonly title: string;
  readonly items: MdItem[];
  readonly rows: RichText[][];
  readonly children: MdSection[];
}

export function sourceName(source: ReadmeSource): string {
  return `${source.owner}/${source.repo}`;
}

// 解析や検証の失敗。どの README のどの見出しで何が足りなかったかを文言に入れる（仕様書 3.5）。
export class ReadmeError extends Error {
  constructor(source: ReadmeSource, heading: string, problem: string) {
    super(`${sourceName(source)} の README の「${heading}」: ${problem}`);
    this.name = "ReadmeError";
  }
}
