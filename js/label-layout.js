/**
 * 機器ラベルの自動配置
 * 候補位置を近い順に試し、重なりのない最初の位置に置く（貪欲法）
 */

// 同じ距離の中で試す方向の順: 下 → 上 → 右 → 左 → 斜め
const DIRECTIONS = [
  [0, 1], [0, -1], [1, 0], [-1, 0],
  [1, 1], [-1, 1], [1, -1], [-1, -1]
];

/**
 * 矩形どうしが重なるか（辺が接するだけなら重ならない扱い）
 * @param {{x: number, y: number, w: number, h: number}} a
 * @param {{x: number, y: number, w: number, h: number}} b
 * @returns {boolean}
 */
export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * 線分が矩形と交わるか（Liang-Barsky法）
 * @param {{x1: number, y1: number, x2: number, y2: number}} segment
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @returns {boolean}
 */
export function segmentIntersectsRect(segment, rect) {
  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  const edges = [
    [-dx, segment.x1 - rect.x],
    [dx, rect.x + rect.w - segment.x1],
    [-dy, segment.y1 - rect.y],
    [dy, rect.y + rect.h - segment.y1]
  ];

  // 線分上で矩形の内側にある区間 [t0, t1] を各辺で狭めていく
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false; // 辺に平行で外側
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      t0 = Math.max(t0, t);
    } else {
      if (t < t0) return false;
      t1 = Math.min(t1, t);
    }
  }
  return true;
}

/**
 * ラベルの配置を決める
 * @param {Array<{id: string, x: number, y: number, w: number, h: number}>} labels - x,yは機器の中心、w,hはラベル枠の大きさ
 * @param {{rects: Array, segments: Array}} obstacles - 避ける対象（機器マーク・配線ラベルの矩形、配線の線分）
 * @param {{iconRadius: number, gap: number, rings: number}} options - 機器マークの半径、マークとの隙間、距離の段数
 * @returns {Map<string, {x: number, y: number, w: number, h: number, leader: boolean}>} x,yはラベル枠の左上、leaderは引き出し線が必要か
 */
export function layoutLabels(labels, obstacles, options) {
  const { iconRadius, gap, rings } = options;
  const placed = [];
  const result = new Map();

  const countOverlaps = (rect) =>
    placed.filter(other => rectsOverlap(rect, other)).length +
    obstacles.rects.filter(other => rectsOverlap(rect, other)).length +
    obstacles.segments.filter(segment => segmentIntersectsRect(segment, rect)).length;

  labels.forEach(label => {
    // 候補を近い順に並べる。0段目は機器マークに隣接、以降はラベルの高さ1つ分ずつ離す
    const candidates = [];
    for (let ring = 0; ring < rings; ring++) {
      const distance = iconRadius + gap + ring * label.h;
      DIRECTIONS.forEach(([dx, dy]) => {
        candidates.push({
          x: label.x + dx * (distance + label.w / 2) - label.w / 2,
          y: label.y + dy * (distance + label.h / 2) - label.h / 2,
          w: label.w,
          h: label.h,
          leader: ring > 0
        });
      });
    }

    // 重なりのない最初の候補。なければ重なりが最も少ない候補
    let best = null;
    let bestOverlaps = Infinity;
    for (const candidate of candidates) {
      const overlaps = countOverlaps(candidate);
      if (overlaps < bestOverlaps) {
        best = candidate;
        bestOverlaps = overlaps;
      }
      if (overlaps === 0) break;
    }

    placed.push(best);
    result.set(label.id, best);
  });

  return result;
}
