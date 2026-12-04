import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Profile } from "../portfolio/models";
import type { ProfileRepository } from "../portfolio/repository";
import { type Readme, type ReadmeSource, SOURCES, sourceName } from "./models";
import { parseMarkdown } from "./parser";
import { buildProfile } from "./usecase";

// README の取得。
export interface ReadmeRepository {
  fetch(source: ReadmeSource): Promise<Readme>;
}

// GitHub の REST API から README を取得する（仕様書 3.2）。
//
// この API を使うのは、本文と一緒に、その版を特定できる blob の SHA が取れるためである。
// token は無くてもよい。2 つとも公開リポジトリで、token は回数の制限を緩めるために付ける。
//
// token が無い場合、回数の制限は取得元の IP アドレスごとに数えられる。Workers Builds の
// ように IP アドレスを他と共有する環境では、自分が呼んでいなくても制限に当たりうる。
// API が応じなかったときは、回数の制限が別になっている raw.githubusercontent.com から
// 本文を取得し、blob の SHA は本文から計算する。
export class GitHubReadmeRepository implements ReadmeRepository {
  readonly #token: string | undefined;

  constructor(token: string | undefined) {
    this.#token = token;
  }

  async fetch(source: ReadmeSource): Promise<Readme> {
    try {
      return await this.#fromApi(source);
    } catch (error) {
      console.warn(`${String(error)}。raw.githubusercontent.com から取得する`);
      return await fromRaw(source);
    }
  }

  async #fromApi(source: ReadmeSource): Promise<Readme> {
    const url = `https://api.github.com/repos/${source.owner}/${source.repo}/readme`;
    const response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(this.#token ? { Authorization: `Bearer ${this.#token}` } : {}),
      },
    });
    if (!response.ok) {
      throw new Error(
        `${sourceName(source)} の README を API で取得できない（HTTP ${response.status}）`,
      );
    }
    const body = (await response.json()) as { sha?: unknown; content?: unknown };
    if (typeof body.sha !== "string" || typeof body.content !== "string") {
      throw new Error(`${sourceName(source)} の README の応答に sha か content が無い`);
    }
    return {
      source,
      sha: body.sha,
      markdown: Buffer.from(body.content, "base64").toString("utf8"),
    };
  }
}

// 既定のブランチの README.md を、そのまま取得する。
async function fromRaw(source: ReadmeSource): Promise<Readme> {
  const url = `https://raw.githubusercontent.com/${source.owner}/${source.repo}/HEAD/README.md`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${sourceName(source)} の README を取得できない（HTTP ${response.status}）`);
  }
  const content = Buffer.from(await response.arrayBuffer());
  return { source, sha: blobSha(content), markdown: content.toString("utf8") };
}

// git が blob に付ける SHA を計算する。API が返す sha と同じ値になる。
export function blobSha(content: Buffer): string {
  return createHash("sha1").update(`blob ${content.length}\0`).update(content).digest("hex");
}

// 取得した README をファイルに置き、次からはそれを返す。
//
// 手元で、開発サーバーを起動するたびに取り直さないために使う（仕様書 3.2）。
// 取り直すときは、置き場所のディレクトリを消す。
export class CachedReadmeRepository implements ReadmeRepository {
  readonly #inner: ReadmeRepository;
  readonly #directory: string;

  constructor(inner: ReadmeRepository, directory: string) {
    this.#inner = inner;
    this.#directory = directory;
  }

  async fetch(source: ReadmeSource): Promise<Readme> {
    const file = join(this.#directory, `${source.owner}--${source.repo}.json`);
    try {
      const cached = JSON.parse(await readFile(file, "utf8")) as Readme;
      return { source, sha: cached.sha, markdown: cached.markdown };
    } catch {
      // 無いか読めなければ、取得して置き直す。
    }
    const readme = await this.#inner.fetch(source);
    await mkdir(this.#directory, { recursive: true });
    await writeFile(file, JSON.stringify({ sha: readme.sha, markdown: readme.markdown }));
    return readme;
  }
}

// 2 つの README から Profile を作る ProfileRepository 実装。ビルドのときだけ動く。
export class ReadmeProfileRepository implements ProfileRepository {
  readonly #readmes: ReadmeRepository;
  #versions: Record<string, string> = {};

  constructor(readmes: ReadmeRepository) {
    this.#readmes = readmes;
  }

  async load(): Promise<Profile> {
    const [profile, curriculumVitae] = await Promise.all([
      this.#readmes.fetch(SOURCES.profile),
      this.#readmes.fetch(SOURCES.curriculumVitae),
    ]);
    this.#versions = {
      [sourceName(profile.source)]: profile.sha,
      [sourceName(curriculumVitae.source)]: curriculumVitae.sha,
    };
    return buildProfile(parseMarkdown(profile.markdown), parseMarkdown(curriculumVitae.markdown));
  }

  // 直前の load で使った README の版。リポジトリの名前から blob の SHA を引ける。
  get versions(): Readonly<Record<string, string>> {
    return this.#versions;
  }
}
