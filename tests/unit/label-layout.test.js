import { describe, it, expect } from 'vitest';
import { layoutLabels, rectsOverlap, segmentIntersectsRect } from '../../js/label-layout.js';

const options = { iconRadius: 4, gap: 1, rings: 4 };
const label = (id, x, y) => ({ id, x, y, w: 40, h: 22 });
const icon = (x, y) => ({ x: x - 4, y: y - 4, w: 8, h: 8 });

describe('ラベル配置', () => {
  describe('交差判定', () => {
    it('矩形の重なりを判定できる', () => {
      const a = { x: 0, y: 0, w: 10, h: 10 };
      expect(rectsOverlap(a, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
      expect(rectsOverlap(a, { x: 10, y: 0, w: 10, h: 10 })).toBe(false); // 辺が接するだけ
      expect(rectsOverlap(a, { x: 20, y: 20, w: 5, h: 5 })).toBe(false);
    });

    it('線分と矩形の交差を判定できる', () => {
      const rect = { x: 0, y: 0, w: 10, h: 10 };
      expect(segmentIntersectsRect({ x1: -5, y1: 5, x2: 15, y2: 5 }, rect)).toBe(true); // 貫通
      expect(segmentIntersectsRect({ x1: 2, y1: 2, x2: 8, y2: 8 }, rect)).toBe(true); // 内側
      expect(segmentIntersectsRect({ x1: -5, y1: -5, x2: 15, y2: -5 }, rect)).toBe(false); // 上を通過
      expect(segmentIntersectsRect({ x1: -5, y1: 5, x2: -1, y2: 5 }, rect)).toBe(false); // 手前で終わる
      expect(segmentIntersectsRect({ x1: 12, y1: -5, x2: 25, y2: 8 }, rect)).toBe(false); // 角の外側を斜めに通過
    });
  });

  describe('配置', () => {
    it('障害物がなければ真下に置き、引き出し線は付けない', () => {
      const layout = layoutLabels([label('a', 100, 100)], { rects: [icon(100, 100)], segments: [] }, options);

      expect(layout.get('a')).toEqual({ x: 80, y: 105, w: 40, h: 22, leader: false });
    });

    it('真下に配線が出ている場合は配線を避ける', () => {
      const cable = { x1: 100, y1: 100, x2: 100, y2: 300 };
      const layout = layoutLabels([label('a', 100, 100)], { rects: [icon(100, 100)], segments: [cable] }, options);

      const rect = layout.get('a');
      expect(segmentIntersectsRect(cable, rect)).toBe(false);
      expect(rect).toMatchObject({ x: 80, y: 73, leader: false }); // 真上
    });

    it('近接した機器のラベルが互いにも機器マークにも重ならない', () => {
      const icons = [icon(100, 100), icon(110, 100)];
      const layout = layoutLabels([label('a', 100, 100), label('b', 110, 100)], { rects: icons, segments: [] }, options);

      const a = layout.get('a');
      const b = layout.get('b');
      expect(rectsOverlap(a, b)).toBe(false);
      icons.forEach(rect => {
        expect(rectsOverlap(a, rect)).toBe(false);
        expect(rectsOverlap(b, rect)).toBe(false);
      });
    });

    it('隣接位置がすべて塞がっていれば離して置き、引き出し線を付ける', () => {
      const blocker = { x: 30, y: 76, w: 140, h: 50 };
      const layout = layoutLabels([label('a', 100, 100)], { rects: [blocker], segments: [] }, options);

      const rect = layout.get('a');
      expect(rectsOverlap(rect, blocker)).toBe(false);
      expect(rect.leader).toBe(true);
    });

    it('すべての候補が塞がっていても位置を返す', () => {
      const blocker = { x: -1000, y: -1000, w: 2000, h: 2000 };
      const layout = layoutLabels([label('a', 100, 100)], { rects: [blocker], segments: [] }, options);

      expect(layout.get('a')).toMatchObject({ x: 80, y: 105 });
    });

    it('格子状に並んだ12台でラベルが重ならず、配線も横切らない', () => {
      const labels = [];
      const icons = [];
      const segments = [];
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          const x = 100 + col * 60;
          const y = 100 + row * 50;
          labels.push(label(`${row}-${col}`, x, y));
          icons.push(icon(x, y));
          if (col > 0) segments.push({ x1: x - 60, y1: y, x2: x, y2: y }); // 左隣と接続
          if (row > 0 && col === 0) segments.push({ x1: x, y1: y - 50, x2: x, y2: y }); // 左端の列を縦に接続
        }
      }

      const rects = [...layoutLabels(labels, { rects: icons, segments }, options).values()];

      expect(rects).toHaveLength(12);
      rects.forEach((rect, i) => {
        rects.slice(i + 1).forEach(other => expect(rectsOverlap(rect, other)).toBe(false));
        icons.forEach(other => expect(rectsOverlap(rect, other)).toBe(false));
        segments.forEach(segment => expect(segmentIntersectsRect(segment, rect)).toBe(false));
      });
    });
  });
});
