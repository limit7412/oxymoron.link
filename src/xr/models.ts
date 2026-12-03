// VR セッションの状態。
//
// - unsupported: 端末が immersive-vr に対応していない。対応の判定が済むまでもこの状態にする
// - idle:        対応していて、まだ入っていない
// - starting:    開始を要求して、端末の応答を待っている
// - active:      VR に入っている
export type XrSessionState = "unsupported" | "idle" | "starting" | "active";

// 基準空間の種類（仕様書 4.5）。
//
// local-floor は原点が床にあり、local は原点がセッションを始めた時点の頭の位置にある。
// 表示する側は、この違いを高さの補正に使う。
export type ReferenceSpaceKind = "local-floor" | "local";
