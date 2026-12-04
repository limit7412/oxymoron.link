import type { PortfolioState, Profile } from "./models";

// 取得元の抽象。README から作る実装と、ビルド済みのデータを読む実装がある。
export interface ProfileRepository {
  load(): Promise<Profile>;
}

// 表示先の抽象。
//
// 状態が変わるたびに、状態の全体を受け取る。どこが変わったかは、表示先が前回と比べて決める。
// Panel のコアは必ず反映し、表示ヒントは扱えるものだけを使う（仕様書 4.4）。
export interface PanelView {
  update(state: PortfolioState): void;
}
