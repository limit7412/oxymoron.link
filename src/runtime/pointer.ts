// マウスとタッチの入力。
//
// ここでは、押したまま動かしたのか、動かさずに離したのかを見分けるところまでを行う。
// それを何として扱うかは、受け取る側が決める。キーボードの操作は、HTML の側の
// ボタンが受ける（page/repository.ts）。

export interface PointerHandlers {
  // 押したまま動かした。動いた量を、画面の高さを 1 とした割合で渡す。右と上が正である。
  drag(right: number, up: number): void;
  // 押さずに動かした。位置を、画面の中央が 0、右と上の端が 1 になる座標で渡す。
  move(x: number, y: number): void;
  // 動かさずに離した。位置は move と同じ座標で渡す。
  tap(x: number, y: number): void;
  // 画面の外へ出た。
  leave(): void;
}

// これ以上動いたら、押して離す操作ではなく、動かす操作として扱う（画素）。
const DRAG_THRESHOLD = 6;

export function watchPointer(target: HTMLElement, handlers: PointerHandlers): void {
  let pressed: { id: number; x: number; y: number; dragging: boolean } | undefined;

  const position = (event: PointerEvent): [number, number] => {
    const box = target.getBoundingClientRect();
    return [
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    ];
  };

  target.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) return;
    pressed = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
    target.setPointerCapture(event.pointerId);
  });

  target.addEventListener("pointermove", (event) => {
    if (!pressed) {
      // タッチでは、押していないあいだの位置は届かない。
      if (event.pointerType === "mouse") handlers.move(...position(event));
      return;
    }
    if (event.pointerId !== pressed.id) return;
    const right = event.clientX - pressed.x;
    const up = pressed.y - event.clientY;
    if (!pressed.dragging && Math.hypot(right, up) < DRAG_THRESHOLD) return;
    pressed.dragging = true;
    pressed.x = event.clientX;
    pressed.y = event.clientY;
    const height = target.getBoundingClientRect().height;
    handlers.drag(right / height, up / height);
  });

  target.addEventListener("pointerup", (event) => {
    if (!pressed || event.pointerId !== pressed.id) return;
    const wasDragging = pressed.dragging;
    pressed = undefined;
    if (!wasDragging) handlers.tap(...position(event));
  });

  target.addEventListener("pointercancel", () => {
    pressed = undefined;
  });

  target.addEventListener("pointerleave", () => {
    if (!pressed) handlers.leave();
  });
}
