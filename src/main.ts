// ブラウザ側の composition root。
//
// 内容は、ビルドのときに index.html へ埋め込んだ一覧として、すでにページにある。
// ここでは、その上に 3D の表示を重ねて起動する（仕様書 2.1）。
// コンテキストの分け方と依存の向きは docs/architecture.md にある。
import "./style.css";
import { ErrorUsecase } from "./error/usecase";
import { type PageMode, PageView } from "./page/repository";
import { XrEntry } from "./page/xr_entry";
import { PortfolioUsecase } from "./portfolio/usecase";
import { hasWebGl2, prefersReducedMotion, xrSystem } from "./runtime/capability";
import { watchPointer } from "./runtime/pointer";
import {
  createRenderer,
  fitToWindow,
  startLoop,
  stopLoop,
  watchContextLoss,
} from "./runtime/renderer";
import { DIMENSIONS } from "./scene/models";
import { Stage } from "./scene/repository";
import { circuitBoard } from "./scene/theme";
import { SnapshotProfileRepository } from "./snapshot/repository";
import { WebXrInputRepository, WebXrSessionRepository } from "./xr/repository";
import { XrUsecase } from "./xr/usecase";

function element<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`index.html に ${selector} が無い`);
  return found;
}

async function boot(): Promise<void> {
  // WebGL2 が無い環境では何もしない。一覧表示がそのまま残る（仕様書 2.1）。
  if (!hasWebGl2()) return;

  const canvas = element<HTMLCanvasElement>("#stage");
  const entry = new XrEntry(
    element<HTMLButtonElement>("#xr-entry"),
    element<HTMLElement>("#xr-status"),
  );
  const renderer = createRenderer(canvas);
  const stage = new Stage(circuitBoard, DIMENSIONS, prefersReducedMotion());

  const page = new PageView(document, (id) => stage.turnTo(id));
  const portfolio = new PortfolioUsecase(new SnapshotProfileRepository(), [stage, page]);
  page.bind(portfolio);

  const xr = new XrUsecase(
    new WebXrSessionRepository(xrSystem(), renderer),
    new WebXrInputRepository(renderer, stage.scene),
    stage,
    portfolio,
    {
      onStateChange(state, kind) {
        entry.show(state);
        const immersive = state === "active";
        stage.setImmersive(immersive);
        page.setImmersive(immersive);
        if (immersive) stage.setFloorAtOrigin(kind === "local-floor");
        // VR の中から始めた再生は、VR を出たら止める。通常表示では、詳細のプレイヤーで再生する。
        if (!immersive) portfolio.stopPlayback();
        if (state === "idle") {
          stage.resetView();
          fitToWindow(renderer, stage.camera);
        }
      },
      onHeadHeight: (height) => stage.alignToHead(height),
    },
  );

  const show = (mode: PageMode) => {
    page.setMode(mode);
    if (mode === "list") {
      stopLoop(renderer);
      return;
    }
    fitToWindow(renderer, stage.camera);
    startLoop(renderer, stage.scene, stage.camera, (seconds) => {
      xr.update();
      stage.tick(seconds);
    });
  };

  const errors = new ErrorUsecase({
    collapse() {
      // VR の中で畳むと、描画が止まったままセッションだけが残る。先に VR を出る。
      xr.exit().catch((error: unknown) => console.error(error));
      stopLoop(renderer);
      page.disableSpatial();
      entry.hide();
    },
  });

  try {
    await portfolio.load();

    entry.onClick(() => {
      const action = xr.state === "active" ? xr.exit() : xr.enter();
      action.catch((error: unknown) => {
        console.error(error);
        entry.showFailure();
      });
    });
    page.onModeRequest(show);

    watchPointer(canvas, {
      // 押したまま動かすと、空間をつかんで動かしたように見せる。視点は逆へ向ける。
      drag: (right, up) => stage.look(-right, -up),
      move: (x, y) => portfolio.point(stage.pickAt(x, y)),
      tap: (x, y) => portfolio.select(stage.pickAt(x, y)),
      leave: () => portfolio.point(undefined),
    });

    window.addEventListener("resize", () => fitToWindow(renderer, stage.camera));
    // WebGL のコンテキストが失われたまま戻らなければ、一覧表示へ落とす（仕様書 4.6）。
    watchContextLoss(canvas, () => {
      errors.fallBack(new Error("WebGL のコンテキストが失われたまま戻らない"));
    });

    show("spatial");
    await xr.prepare();
  } catch (error) {
    errors.fallBack(error);
  }
}

void boot();
