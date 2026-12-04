import type { Plugin } from "vite";
import type { Panel, Profile } from "../src/portfolio/models";
import { buildPanels } from "../src/portfolio/panels";
import {
  CachedReadmeRepository,
  GitHubReadmeRepository,
  type ReadmeRepository,
  ReadmeProfileRepository,
} from "../src/readme/repository";
import { renderHead, renderList } from "./html";
import { TRACKS } from "./site";

// ビルド側の composition root（仕様書 3.1）。
//
// Vite のプラグインとして動き、ビルドと開発サーバーの起動のたびに、README を取得して
// Profile を作る。取得か検証に失敗すればビルドが失敗し、デプロイまで進まない。
// 生成物は 4 つある（仕様書 3.6）。
//
// - Profile の JSON。モジュール virtual:profile として、ブラウザ向けのバンドルに入れる
// - 一覧表示の HTML。index.html の <!--portfolio:list--> と置き換える
// - メタ情報。index.html の <!--portfolio:head--> と置き換える
// - build-info.json。どの README のどの版から作ったかを記録し、配信物に入れる

const PROFILE_MODULE = "virtual:profile";
// Rollup の決まりで、実体のファイルが無いモジュールの ID は \0 で始める。
const RESOLVED_PROFILE_MODULE = `\0${PROFILE_MODULE}`;
// 取得した README を手元に置く場所。commit しない（.gitignore）。
const CACHE_DIRECTORY = ".cache/readme";

interface Generated {
  profile: Profile;
  panels: Panel[];
  versions: Readonly<Record<string, string>>;
}

function readmeRepository(): ReadmeRepository {
  // GITHUB_TOKEN があれば付ける。GitHub Actions では、Actions が発行するものを渡している。
  const github = new GitHubReadmeRepository(process.env.GITHUB_TOKEN || undefined);
  // CI と Workers Builds では、キャッシュを使わずに毎回取り直す。
  const fresh = process.env.CI || process.env.WORKERS_CI;
  return fresh ? github : new CachedReadmeRepository(github, CACHE_DIRECTORY);
}

async function generate(): Promise<Generated> {
  const profiles = new ReadmeProfileRepository(readmeRepository());
  // README から作った内容に、このサイトが独自に持つ内容を足す。
  const profile: Profile = { ...(await profiles.load()), tracks: TRACKS };
  return { profile, panels: buildPanels(profile), versions: profiles.versions };
}

export function portfolio(): Plugin {
  let generated: Generated | undefined;
  const content = (): Generated => {
    if (!generated) throw new Error("内容の生成が済んでいない");
    return generated;
  };

  return {
    name: "oxymoron-link:portfolio",

    async buildStart() {
      generated = await generate();
    },

    resolveId(id) {
      return id === PROFILE_MODULE ? RESOLVED_PROFILE_MODULE : undefined;
    },

    load(id) {
      if (id !== RESOLVED_PROFILE_MODULE) return undefined;
      return `export default ${JSON.stringify(content().profile)};`;
    },

    transformIndexHtml(html) {
      const { profile, panels } = content();
      return html
        .replace("<!--portfolio:head-->", () => renderHead(profile))
        .replace("<!--portfolio:list-->", () => renderList(profile, panels));
    },

    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "build-info.json",
        source: `${JSON.stringify({ readmes: content().versions }, null, 2)}\n`,
      });
    },
  };
}
