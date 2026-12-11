import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CanvasRenderer } from '../../js/canvas.js';
import { DeviceManager } from '../../js/devices.js';
import { CableManager } from '../../js/cables.js';
import { ProjectManager } from '../../js/project.js';

describe('Canvas描画', () => {
  let canvas;
  let ctx;
  let renderer;
  let deviceManager;
  let cableManager;
  let projectManager;

  beforeEach(() => {
    // Canvas要素を作成
    canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;

    // モックコンテキストを作成
    ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      font: '',
      textAlign: '',
      textBaseline: '',
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      arc: vi.fn(),
      drawImage: vi.fn(),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      measureText: vi.fn(() => ({ width: 0 })),
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      setLineDash: vi.fn(),
      getLineDash: vi.fn(() => [])
    };

    canvas.getContext = vi.fn(() => ctx);
    canvas.toDataURL = vi.fn(() => 'data:image/png;base64,fake');

    deviceManager = new DeviceManager();
    cableManager = new CableManager();
    projectManager = new ProjectManager(deviceManager, cableManager);

    renderer = new CanvasRenderer(canvas, projectManager);
  });

  describe('初期化', () => {
    it('レンダラーが正しく初期化される', () => {
      expect(renderer.canvas).toBe(canvas);
      expect(renderer.ctx).toBe(ctx);
      expect(renderer.zoom).toBe(1.0);
      expect(renderer.panX).toBe(0);
      expect(renderer.panY).toBe(0);
    });
  });

  describe('ズーム操作', () => {
    it('ズームインできる', () => {
      renderer.zoomIn();
      expect(renderer.zoom).toBe(1.1);
    });

    it('ズームアウトできる', () => {
      renderer.zoomOut();
      expect(renderer.zoom).toBe(0.9);
    });

    it('最大ズームを超えない', () => {
      for (let i = 0; i < 100; i++) {
        renderer.zoomIn();
      }
      expect(renderer.zoom).toBeLessThanOrEqual(5.0);
    });

    it('最小ズームを下回らない', () => {
      for (let i = 0; i < 100; i++) {
        renderer.zoomOut();
      }
      expect(renderer.zoom).toBeGreaterThanOrEqual(0.1);
    });

    it('ズームをリセットできる', () => {
      renderer.zoomIn();
      renderer.zoomIn();
      renderer.resetZoom();
      expect(renderer.zoom).toBe(1.0);
      expect(renderer.panX).toBe(0);
      expect(renderer.panY).toBe(0);
    });

    it('横長の画像は幅に合わせて中央に配置する', () => {
      projectManager.setImage('data:image/png;base64,abc', 1600, 600);
      renderer.fitToImage();
      expect(renderer.zoom).toBe(0.5);
      expect(renderer.panX).toBe(0);
      expect(renderer.panY).toBe(150);
    });

    it('縦長の画像は高さに合わせて中央に配置する', () => {
      projectManager.setImage('data:image/png;base64,abc', 300, 1200);
      renderer.fitToImage();
      expect(renderer.zoom).toBe(0.5);
      expect(renderer.panX).toBe(325);
      expect(renderer.panY).toBe(0);
    });

    it('画像がない場合はリセットと同じになる', () => {
      renderer.zoomIn();
      renderer.fitToImage();
      expect(renderer.zoom).toBe(1.0);
      expect(renderer.panX).toBe(0);
    });
  });

  describe('座標変換', () => {
    it('Canvas座標を実座標に変換できる', () => {
      renderer.zoom = 2.0;
      renderer.panX = 100;
      renderer.panY = 50;

      const real = renderer.canvasToReal(300, 250);
      expect(real.x).toBe(100); // (300 - 100) / 2
      expect(real.y).toBe(100); // (250 - 50) / 2
    });

    it('実座標をCanvas座標に変換できる', () => {
      renderer.zoom = 2.0;
      renderer.panX = 100;
      renderer.panY = 50;

      const canvas = renderer.realToCanvas(100, 100);
      expect(canvas.x).toBe(300); // 100 * 2 + 100
      expect(canvas.y).toBe(250); // 100 * 2 + 50
    });
  });

  describe('描画メソッド', () => {
    it('クリアできる', () => {
      const clearRectSpy = vi.spyOn(ctx, 'clearRect');
      renderer.clear();
      expect(clearRectSpy).toHaveBeenCalled();
    });

    it('背景画像を描画できる', () => {
      projectManager.setImage('data:image/png;base64,test', 800, 600);

      // 画像読み込みを待つ
      return new Promise(resolve => {
        setTimeout(() => {
          renderer.drawBackground();
          // drawImageが呼ばれたか、またはsaveが呼ばれていることを確認
          expect(ctx.save).toHaveBeenCalled();
          resolve();
        }, 10);
      });
    });

    it('グリッドを描画できる', () => {
      // グリッド表示をONにする
      projectManager.updateSettings({ showGrid: true });
      renderer.drawGrid();
      expect(ctx.stroke).toHaveBeenCalled();
    });

    it('スケール線を描画できる', () => {
      projectManager.setScale(0, 0, 100, 0, 10);

      renderer.drawScale();
      expect(ctx.stroke).toHaveBeenCalled();
    });

    it('機器を描画できる', () => {
      deviceManager.addDevice('router', 100, 200);
      deviceManager.addDevice('pc', 300, 400);

      renderer.drawDevices();
      expect(ctx.fill).toHaveBeenCalled();
      expect(ctx.stroke).toHaveBeenCalled();
    });

    it('配線を描画できる（詳細モード）', () => {
      const device1 = deviceManager.addDevice('router', 0, 0);
      const device2 = deviceManager.addDevice('poe_sw', 300, 0);

      projectManager.setScale(0, 0, 100, 0, 10);
      cableManager.addDetailedCable(
        device1.id,
        device2.id,
        [],
        'Cable-1',
        deviceManager,
        10
      );

      renderer.drawCables();
      expect(ctx.stroke).toHaveBeenCalled();
    });

    it('配線を描画できる（簡易モード）', () => {
      const device1 = deviceManager.addDevice('router', 0, 0);
      const device2 = deviceManager.addDevice('poe_sw', 300, 0);

      cableManager.addSimpleCable(
        device1.id,
        device2.id,
        10,
        'Cable-2',
        deviceManager
      );

      renderer.drawCables();
      expect(ctx.stroke).toHaveBeenCalled();
    });
  });

  describe('選択ハイライト', () => {
    it('選択された機器をハイライト表示する', () => {
      const device = deviceManager.addDevice('router', 100, 200);
      renderer.selectedDeviceId = device.id;

      renderer.drawDevices();
      expect(ctx.stroke).toHaveBeenCalled();
    });

    it('選択された配線をハイライト表示する', () => {
      const device1 = deviceManager.addDevice('router', 0, 0);
      const device2 = deviceManager.addDevice('poe_sw', 300, 0);
      const cable = cableManager.addSimpleCable(
        device1.id,
        device2.id,
        10,
        'Cable-1',
        deviceManager
      );

      renderer.selectedCableId = cable.id;

      renderer.drawCables();
      expect(ctx.stroke).toHaveBeenCalled();
    });
  });

  describe('注釈', () => {
    it('枠の内側で当たり、外側では当たらない', () => {
      ctx.measureText.mockReturnValue({ width: 40 });
      const annotation = projectManager.annotationManager.addAnnotation('note', 100, 100);

      // 枠は幅48（文字40 + 余白4×2）・高さ22で、(100, 100) が左端中央
      expect(renderer.getAnnotationRect(annotation)).toEqual({ x: 100, y: 89, w: 48, h: 22 });
      expect(renderer.getAnnotationAt(100, 100)).toBe(annotation);
      expect(renderer.getAnnotationAt(147, 110)).toBe(annotation);
      expect(renderer.getAnnotationAt(95, 100)).toBeNull(); // 基準点より左には伸びない
      expect(renderer.getAnnotationAt(150, 100)).toBeNull();
      expect(renderer.getAnnotationAt(110, 115)).toBeNull();
    });

    it('重なっている場合は後から置いた注釈を返す', () => {
      ctx.measureText.mockReturnValue({ width: 40 });
      projectManager.annotationManager.addAnnotation('first', 100, 100);
      const second = projectManager.annotationManager.addAnnotation('second', 105, 100);

      expect(renderer.getAnnotationAt(110, 100)).toBe(second);
    });

    it('注釈の文字を紫で描画する', () => {
      const drawn = [];
      ctx.fillText.mockImplementation((text) => drawn.push({ text, color: ctx.fillStyle }));
      projectManager.annotationManager.addAnnotation('養生テープで固定', 100, 100);

      renderer.drawAnnotations();

      expect(drawn).toEqual([{ text: '養生テープで固定', color: '#9C27B0' }]);
    });

    it('機器ラベルが注釈の枠を避ける', () => {
      ctx.measureText.mockReturnValue({ width: 40 });
      const drawn = [];
      ctx.fillText.mockImplementation((text, x, y) => drawn.push({ text, x, y }));
      deviceManager.addDevice('router', 100, 100, 'R1');
      // 機器の真下（ラベルの第一候補の位置）に注釈を置く
      projectManager.annotationManager.addAnnotation('note', 100, 118);

      renderer.drawDeviceLabels();

      // 真下を避けて真上に置かれる
      expect(drawn).toHaveLength(1);
      expect(drawn[0].text).toBe('R1');
      expect(drawn[0].y).toBeLessThan(100);
    });
  });

  describe('全体描画', () => {
    it('全要素をまとめて描画できる', () => {
      projectManager.setImage('data:image/png;base64,test', 800, 600);
      projectManager.setScale(0, 0, 100, 0, 10);
      deviceManager.addDevice('router', 100, 200);
      deviceManager.addDevice('pc', 300, 400);

      renderer.render();

      expect(ctx.clearRect).toHaveBeenCalled();
      expect(ctx.fillRect).toHaveBeenCalled();
    });
  });
});
