import { describe, it, expect, beforeEach } from 'vitest';
import { AnnotationManager } from '../../js/annotations.js';

describe('注釈管理', () => {
  let annotationManager;

  beforeEach(() => {
    annotationManager = new AnnotationManager();
  });

  it('注釈を追加できる', () => {
    const annotation = annotationManager.addAnnotation('養生テープで固定', 100, 200);

    expect(annotation.id).toBeDefined();
    expect(annotation).toMatchObject({ text: '養生テープで固定', x: 100, y: 200 });
    expect(annotationManager.getAllAnnotations()).toHaveLength(1);
    expect(annotationManager.getAnnotationById(annotation.id)).toBe(annotation);
  });

  it('注釈を移動できる', () => {
    const annotation = annotationManager.addAnnotation('note', 0, 0);

    expect(annotationManager.moveAnnotation(annotation.id, 30, 40)).toBe(true);
    expect(annotation).toMatchObject({ x: 30, y: 40 });
    expect(annotationManager.moveAnnotation('unknown', 1, 1)).toBe(false);
  });

  it('注釈の文字列を更新できる', () => {
    const annotation = annotationManager.addAnnotation('before', 0, 0);

    expect(annotationManager.updateAnnotationText(annotation.id, 'after')).toBe(true);
    expect(annotation.text).toBe('after');
    expect(annotationManager.updateAnnotationText('unknown', 'x')).toBe(false);
  });

  it('注釈を削除できる', () => {
    const a = annotationManager.addAnnotation('a', 0, 0);
    const b = annotationManager.addAnnotation('b', 10, 10);

    expect(annotationManager.removeAnnotation(a.id)).toBe(true);
    expect(annotationManager.getAllAnnotations()).toEqual([b]);
    expect(annotationManager.removeAnnotation(a.id)).toBe(false);
  });

  it('エクスポートしたデータをインポートで復元できる', () => {
    annotationManager.addAnnotation('a', 1, 2);
    annotationManager.addAnnotation('b', 3, 4);
    const data = annotationManager.exportData();

    const restored = new AnnotationManager();
    restored.importData(data);

    expect(restored.getAllAnnotations()).toEqual(data);
    // エクスポートしたデータは元の注釈と独立している
    data[0].text = 'changed';
    expect(annotationManager.getAllAnnotations()[0].text).toBe('a');
  });

  it('全データをクリアできる', () => {
    annotationManager.addAnnotation('a', 0, 0);
    annotationManager.clear();

    expect(annotationManager.getAllAnnotations()).toEqual([]);
  });
});
