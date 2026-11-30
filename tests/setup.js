import { beforeAll, afterEach } from 'vitest';

// Node.js 25以降はグローバルのlocalStorage（起動オプションなしではundefined）が
// jsdomのlocalStorageを隠すため、使えない場合はメモリ上の代替を差し込む
if (typeof localStorage === 'undefined') {
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)); },
      removeItem: (key) => { store.delete(key); },
      clear: () => store.clear(),
      key: (index) => [...store.keys()][index] ?? null,
      get length() { return store.size; }
    }
  });
}

// Canvas APIのモック
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textAlign: '',
    textBaseline: '',
    fillRect: () => {},
    strokeRect: () => {},
    clearRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
    fill: () => {},
    arc: () => {},
    drawImage: () => {},
    fillText: () => {},
    strokeText: () => {},
    measureText: () => ({ width: 0 }),
    save: () => {},
    restore: () => {},
    scale: () => {},
    translate: () => {},
    rotate: () => {},
    setLineDash: () => {},
    getLineDash: () => [],
    createLinearGradient: () => ({
      addColorStop: () => {}
    }),
    createRadialGradient: () => ({
      addColorStop: () => {}
    })
  });

  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,fake';

  // Image のモック
  global.Image = class {
    constructor() {
      setTimeout(() => {
        this.onload && this.onload();
      }, 0);
    }
  };
});

// 各テスト後にクリーンアップ
afterEach(() => {
  // DOMが存在する場合のみクリーンアップ
  if (typeof document !== 'undefined') {
    document.body.innerHTML = '';
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.clear();
  }
});
