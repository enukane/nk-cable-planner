import { generateUUID } from './utils.js';

/**
 * 注釈管理クラス
 */
export class AnnotationManager {
  constructor() {
    this.annotations = [];
  }

  /**
   * 注釈を追加
   * @param {string} text - 注釈の文字列
   * @param {number} x - X座標（枠の左端）
   * @param {number} y - Y座標（枠の上下中央）
   * @returns {Object} 追加した注釈オブジェクト
   */
  addAnnotation(text, x, y) {
    const annotation = { id: generateUUID(), text, x, y };
    this.annotations.push(annotation);
    return annotation;
  }

  /**
   * IDで注釈を取得
   * @param {string} id - 注釈ID
   * @returns {Object|undefined} 注釈オブジェクト
   */
  getAnnotationById(id) {
    return this.annotations.find(annotation => annotation.id === id);
  }

  /**
   * 全注釈を取得
   * @returns {Array} 注釈の配列
   */
  getAllAnnotations() {
    return this.annotations;
  }

  /**
   * 注釈を削除
   * @param {string} id - 注釈ID
   * @returns {boolean} 削除成功時true
   */
  removeAnnotation(id) {
    const index = this.annotations.findIndex(annotation => annotation.id === id);
    if (index === -1) {
      return false;
    }

    this.annotations.splice(index, 1);
    return true;
  }

  /**
   * 注釈を移動
   * @param {string} id - 注釈ID
   * @param {number} x - 新しいX座標
   * @param {number} y - 新しいY座標
   * @returns {boolean} 移動成功時true
   */
  moveAnnotation(id, x, y) {
    const annotation = this.getAnnotationById(id);
    if (!annotation) {
      return false;
    }

    annotation.x = x;
    annotation.y = y;
    return true;
  }

  /**
   * 注釈の文字列を更新
   * @param {string} id - 注釈ID
   * @param {string} text - 新しい文字列
   * @returns {boolean} 更新成功時true
   */
  updateAnnotationText(id, text) {
    const annotation = this.getAnnotationById(id);
    if (!annotation) {
      return false;
    }

    annotation.text = text;
    return true;
  }

  /**
   * データをエクスポート
   * @returns {Array} 注釈データの配列
   */
  exportData() {
    return this.annotations.map(annotation => ({ ...annotation }));
  }

  /**
   * データをインポート
   * @param {Array} data - 注釈データの配列
   */
  importData(data) {
    this.annotations = data.map(annotation => ({ ...annotation }));
  }

  /**
   * 全データをクリア
   */
  clear() {
    this.annotations = [];
  }
}
