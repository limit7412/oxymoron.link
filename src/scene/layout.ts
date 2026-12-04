import type { Dimensions, Placement } from "./models";

// 弧状の配置の計算（仕様書 4.5）。Three.js には依存しない。

// 位置のヒント（slot）の並びから、パネルの置き場所を決める。
//
// 1 段に並べたときの広がりが上限に収まれば、slot に間隔を掛けた角度に置く。
// 収まらなければ 2 段に分ける。正面（slot が 0）のパネルは中央に 1 枚で残し、
// 左右のそれぞれで、正面に近いものから順に上段、下段と振り分ける。
export function arrange(slots: readonly number[], dimensions: Dimensions): Placement[] {
  if (slots.length === 0) return [];
  const span = (Math.max(...slots) - Math.min(...slots)) * dimensions.spacing;
  if (span <= dimensions.maxSpan) {
    return slots.map((slot) => ({ angle: slot * dimensions.spacing, lift: 0 }));
  }
  const lift = (dimensions.panelHeight + dimensions.rowGap) / 2;
  return slots.map((slot) => {
    if (slot === 0) return { angle: 0, lift: 0 };
    const order = Math.abs(slot);
    return {
      angle: Math.sign(slot) * Math.ceil(order / 2) * dimensions.spacing,
      lift: order % 2 === 1 ? lift : -lift,
    };
  });
}

export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

// 角度と距離から、床の上の点を求める。正面が -Z、右が +X である。
export function onFloor(angle: number, distance: number): Point {
  const radians = (angle * Math.PI) / 180;
  return { x: distance * Math.sin(radians), y: 0, z: -distance * Math.cos(radians) };
}

// パネルの中心の位置を求める。center は、段のずれを足す前の中心の高さである。
export function panelPosition(placement: Placement, radius: number, center: number): Point {
  return { ...onFloor(placement.angle, radius), y: center + placement.lift };
}

// パネルを利用者へ向ける回転（Y 軸まわり、ラジアン）。
export function facingYaw(angle: number): number {
  return (-angle * Math.PI) / 180;
}

// 配線の内側の端までの距離と、向きを変える 2 つの位置までの距離（m）。
const TRACE_START = 0.5;
const TRACE_BEND = 1.0;
const TRACE_FAN = 1.5;
// 足元の近くでは、配線を正面へ寄せて束ねる。その寄せ具合。
const TRACE_GATHER = 0.6;

// 足元からパネルへ繋がる配線の道筋を求める（仕様書 2.5）。
//
// 足元の輪から外へ出て、途中で向きを変えてパネルの真下へ行き、パネルの下の辺まで上がる。
export function tracePath(placement: Placement, dimensions: Dimensions, center: number): Point[] {
  const gathered = placement.angle * TRACE_GATHER;
  const bottom = center + placement.lift - dimensions.panelHeight / 2;
  const foot = onFloor(placement.angle, dimensions.radius);
  return [
    onFloor(gathered, TRACE_START),
    onFloor(gathered, TRACE_BEND),
    onFloor(placement.angle, TRACE_FAN),
    foot,
    { ...foot, y: Math.max(bottom, 0) },
  ];
}
