import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from "three";
import type { Dimensions, Theme } from "./models";

// 回路基板のテーマ（仕様書 2.5）。
//
// 黒に近い空間の床に、青い配線が光の線として走る。色は実機での見え方で確定する。

// 床の格子の広さ（m）と、目の間隔（m）。
const FLOOR_SIZE = 12;
const FLOOR_PITCH = 0.5;
// 足元の輪の半径（m）と、角の数。配線の内側の端が、この輪に繋がる。
const RING_RADIUS = 0.5;
const RING_CORNERS = 8;

export const circuitBoard: Theme = {
  palette: {
    background: "#05070a",
    floor: "#111822",
    trace: "#3ea6ff",
    active: "#ffb347",
    face: "#0b0e13",
    faceFocused: "#141c2a",
    text: "#d8e0f0",
    head: "#3ea6ff",
    muted: "#7c8798",
  },
  font: '"Noto Sans JP", "Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic UI", "Meiryo", sans-serif',
  pulseSpeed: 1.6,
  pulseRadius: 0.025,

  floor(_dimensions: Dimensions) {
    const floor = new LineSegments(
      segments(gridSegments()),
      new LineBasicMaterial({ color: this.palette.floor }),
    );
    const ring = new LineSegments(
      segments(ringSegments()),
      new LineBasicMaterial({ color: this.palette.trace }),
    );
    // 輪を格子と同じ面に重ねると、線がちらつく。
    ring.position.y = 0.004;
    floor.add(ring);
    return floor;
  },
};

function segments(points: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  return geometry;
}

function gridSegments(): number[] {
  const half = FLOOR_SIZE / 2;
  const points: number[] = [];
  for (let at = -half; at <= half; at += FLOOR_PITCH) {
    points.push(at, 0, -half, at, 0, half);
    points.push(-half, 0, at, half, 0, at);
  }
  return points;
}

function ringSegments(): number[] {
  const points: number[] = [];
  for (let corner = 0; corner < RING_CORNERS; corner += 1) {
    for (const index of [corner, corner + 1]) {
      const radians = ((index + 0.5) / RING_CORNERS) * Math.PI * 2;
      points.push(RING_RADIUS * Math.sin(radians), 0, -RING_RADIUS * Math.cos(radians));
    }
  }
  return points;
}
