import profile from "virtual:profile";
import type { Profile } from "../portfolio/models";
import type { ProfileRepository } from "../portfolio/repository";

// ビルドのときに生成した Profile を返す ProfileRepository 実装。
//
// Profile は virtual:profile というモジュールとしてバンドルに入っている（build/main.ts）。
// ブラウザは GitHub へ問い合わせない。
export class SnapshotProfileRepository implements ProfileRepository {
  async load(): Promise<Profile> {
    return profile;
  }
}
