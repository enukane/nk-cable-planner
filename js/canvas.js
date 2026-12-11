import { CONSTANTS } from './constants.js';
import { layoutLabels } from './label-layout.js';

/**
 * Canvas描画クラス
 */
export class CanvasRenderer {
  constructor(canvas, projectManager) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.projectManager = projectManager;

    // 変換パラメータ
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;

    // 選択状態
    this.selectedDeviceId = null;
    this.selectedCableId = null;
    this.selectedAnnotationId = null;

    // 一時描画用
    this.tempPoints = [];
    this.tempFromDevice = null;

    // 背景画像キャッシュ
    this.backgroundImage = null;
  }

  /**
   * Canvas座標を実座標に変換
   * @param {number} canvasX - Canvas X座標
   * @param {number} canvasY - Canvas Y座標
   * @returns {Object} 実座標 {x, y}
   */
  canvasToReal(canvasX, canvasY) {
    return {
      x: (canvasX - this.panX) / this.zoom,
      y: (canvasY - this.panY) / this.zoom
    };
  }

  /**
   * 実座標をCanvas座標に変換
   * @param {number} realX - 実 X座標
   * @param {number} realY - 実 Y座標
   * @returns {Object} Canvas座標 {x, y}
   */
  realToCanvas(realX, realY) {
    return {
      x: realX * this.zoom + this.panX,
      y: realY * this.zoom + this.panY
    };
  }

  /**
   * ズームイン
   */
  zoomIn() {
    this.zoom = Math.min(this.zoom + CONSTANTS.ZOOM_STEP, CONSTANTS.MAX_ZOOM);
  }

  /**
   * ズームアウト
   */
  zoomOut() {
    this.zoom = Math.max(this.zoom - CONSTANTS.ZOOM_STEP, CONSTANTS.MIN_ZOOM);
  }

  /**
   * ズームをリセット
   */
  resetZoom() {
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
  }

  /**
   * 背景画像全体がCanvasに収まるようにズームし、中央に配置する
   */
  fitToImage() {
    const image = this.projectManager.image;
    if (!image) {
      this.resetZoom();
      return;
    }

    // 縦横のうち先にCanvasの端に届く方に合わせる
    this.zoom = Math.min(this.canvas.width / image.width, this.canvas.height / image.height);
    this.panX = (this.canvas.width - image.width * this.zoom) / 2;
    this.panY = (this.canvas.height - image.height * this.zoom) / 2;
  }

  /**
   * Canvasをクリア
   */
  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * 背景画像を描画
   */
  drawBackground() {
    if (!this.projectManager.image) {
      return;
    }

    if (!this.backgroundImage) {
      this.backgroundImage = new Image();
      // 読込は非同期のため、完了した時点で再描画する
      this.backgroundImage.onload = () => this.render();
      this.backgroundImage.src = this.projectManager.image.dataUrl;
    }

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    if (this.backgroundImage.complete) {
      // 配線を際立たせるため、背景画像を少し薄く描く
      this.ctx.globalAlpha = CONSTANTS.BACKGROUND_IMAGE_OPACITY;
      this.ctx.drawImage(
        this.backgroundImage,
        0,
        0,
        this.projectManager.image.width,
        this.projectManager.image.height
      );
    }

    this.ctx.restore();
  }

  /**
   * グリッドを描画
   */
  drawGrid() {
    if (!this.projectManager.settings.showGrid) {
      return;
    }

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    this.ctx.strokeStyle = '#DDDDDD';
    this.ctx.lineWidth = 1 / this.zoom;

    const gridSize = CONSTANTS.GRID_SIZE;
    const startX = Math.floor(-this.panX / this.zoom / gridSize) * gridSize;
    const startY = Math.floor(-this.panY / this.zoom / gridSize) * gridSize;
    const endX = startX + this.canvas.width / this.zoom + gridSize;
    const endY = startY + this.canvas.height / this.zoom + gridSize;

    this.ctx.beginPath();
    for (let x = startX; x < endX; x += gridSize) {
      this.ctx.moveTo(x, startY);
      this.ctx.lineTo(x, endY);
    }
    for (let y = startY; y < endY; y += gridSize) {
      this.ctx.moveTo(startX, y);
      this.ctx.lineTo(endX, y);
    }
    this.ctx.stroke();

    this.ctx.restore();
  }

  /**
   * スケール基準線を描画
   */
  drawScale() {
    if (!this.projectManager.scale) {
      return;
    }

    const scale = this.projectManager.scale;

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    this.ctx.strokeStyle = '#FF0000';
    this.ctx.lineWidth = CONSTANTS.SCALE_LINE_WIDTH / this.zoom;

    this.ctx.beginPath();
    this.ctx.moveTo(scale.x1, scale.y1);
    this.ctx.lineTo(scale.x2, scale.y2);
    this.ctx.stroke();

    // スケール情報を表示
    const midX = (scale.x1 + scale.x2) / 2;
    const midY = (scale.y1 + scale.y2) / 2;

    this.ctx.fillStyle = '#FF0000';
    this.ctx.font = `${14 / this.zoom}px sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.fillText(`${scale.realLength}m`, midX, midY - 10 / this.zoom);

    this.ctx.restore();
  }

  /**
   * 機器を描画
   */
  drawDevices() {
    const devices = this.projectManager.deviceManager.getAllDevices();

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    devices.forEach(device => {
      const isSelected = device.id === this.selectedDeviceId;
      const size = CONSTANTS.DEVICE_ICON_SIZE;

      if (device.type === 'power_outlet' || device.type === 'lan_patch') {
        // 電源アウトレットとLANパッチは四角で描画
        const halfSize = size / 2;
        this.ctx.fillStyle = device.color;
        this.ctx.fillRect(device.x - halfSize, device.y - halfSize, size, size);

        // 枠線
        this.ctx.strokeStyle = isSelected ? '#FF0000' : '#000000';
        this.ctx.lineWidth = (isSelected ? 3 : 2) / this.zoom;
        this.ctx.strokeRect(device.x - halfSize, device.y - halfSize, size, size);
      } else if (device.type === 'custom') {
        // カスタムデバイスは三角で描画
        const halfSize = size / 2;
        this.ctx.beginPath();
        // 上向き三角形
        this.ctx.moveTo(device.x, device.y - halfSize);  // 上の頂点
        this.ctx.lineTo(device.x - halfSize, device.y + halfSize);  // 左下
        this.ctx.lineTo(device.x + halfSize, device.y + halfSize);  // 右下
        this.ctx.closePath();

        this.ctx.fillStyle = device.color;
        this.ctx.fill();

        // 枠線
        this.ctx.strokeStyle = isSelected ? '#FF0000' : '#000000';
        this.ctx.lineWidth = (isSelected ? 3 : 2) / this.zoom;
        this.ctx.stroke();
      } else {
        // 他の機器は円で描画
        const radius = size / 2;
        this.ctx.beginPath();
        this.ctx.arc(device.x, device.y, radius, 0, Math.PI * 2);
        this.ctx.fillStyle = device.color;
        this.ctx.fill();

        // 枠線
        this.ctx.strokeStyle = isSelected ? '#FF0000' : '#000000';
        this.ctx.lineWidth = (isSelected ? 3 : 2) / this.zoom;
        this.ctx.stroke();
      }
    });

    this.ctx.restore();
  }

  /**
   * 配線を描画
   */
  drawCables() {
    const cables = this.projectManager.cableManager.getAllCables();
    const devices = this.projectManager.deviceManager;

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    cables.forEach(cable => {
      const fromDevice = devices.getDeviceById(cable.fromDeviceId);
      const toDevice = devices.getDeviceById(cable.toDeviceId);

      if (!fromDevice || !toDevice) {
        return;
      }

      const isSelected = cable.id === this.selectedCableId;

      this.ctx.strokeStyle = cable.color;
      this.ctx.lineWidth = (isSelected ? CONSTANTS.SELECTED_LINE_WIDTH : CONSTANTS.LINE_WIDTH) / this.zoom;

      // 線スタイル設定
      if (cable.lineStyle === CONSTANTS.LINE_STYLE.DASHED) {
        this.ctx.setLineDash([10 / this.zoom, 5 / this.zoom]);
      } else {
        this.ctx.setLineDash([]);
      }

      // 配線を描画
      this.ctx.beginPath();
      this.ctx.moveTo(fromDevice.x, fromDevice.y);

      if (cable.mode === 'detailed' && cable.waypoints) {
        cable.waypoints.forEach(point => {
          this.ctx.lineTo(point.x, point.y);
        });
      }

      this.ctx.lineTo(toDevice.x, toDevice.y);
      this.ctx.stroke();

      // ラベル表示（表示可否はdrawCableLabel内で判定）
      this.drawCableLabel(cable, fromDevice, toDevice);
    });

    this.ctx.restore();
  }

  /**
   * 配線ラベルを描画
   * @param {Object} cable - ケーブルオブジェクト
   * @param {Object} fromDevice - 始点機器
   * @param {Object} toDevice - 終点機器
   */
  drawCableLabel(cable, fromDevice, toDevice) {
    // showCableLabels設定がオフの場合は表示しない
    if (!this.projectManager.settings.showCableLabels) {
      return;
    }

    const rect = this.getCableLabelRect(cable, fromDevice, toDevice);
    const midX = rect.x + rect.w / 2;
    const midY = rect.y + rect.h / 2;

    const length = this.projectManager.settings.roundingMode
      ? cable.roundedLength
      : cable.lengthWithMargin;

    const modeText = cable.mode === 'detailed' ? '' : '[Simple] ';
    const offsetText = cable.offset > 0 ? ` (+${cable.offset.toFixed(1)}m)` : '';
    const label = `${modeText}${cable.name}\n${length.toFixed(1)}m${offsetText}`;

    this.ctx.fillStyle = '#000000';
    this.ctx.font = `${10 / this.zoom}px sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    // 背景
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    // テキスト
    this.ctx.fillStyle = '#000000';
    const lines = label.split('\n');
    lines.forEach((line, index) => {
      this.ctx.fillText(line, midX, midY + (index - 0.5) * 12 / this.zoom);
    });
  }

  /**
   * 配線ラベルの背景矩形を取得（始点と終点の中間に置く）
   * @param {Object} cable - ケーブルオブジェクト
   * @param {Object} fromDevice - 始点機器
   * @param {Object} toDevice - 終点機器
   * @returns {{x: number, y: number, w: number, h: number}} 矩形
   */
  getCableLabelRect(cable, fromDevice, toDevice) {
    // オフセット表示がある場合は幅を広げる
    const w = (cable.offset > 0 ? 80 : 60) / this.zoom;
    const h = 30 / this.zoom;

    return {
      x: (fromDevice.x + toDevice.x) / 2 - w / 2,
      y: (fromDevice.y + toDevice.y) / 2 - h / 2,
      w,
      h
    };
  }

  /**
   * 一時配線を描画（配線作成中）
   * @param {Object} currentPoint - 現在のマウス座標 {x, y}
   */
  drawTempCable(currentPoint) {
    if (!this.tempFromDevice || this.tempPoints.length === 0) {
      return;
    }

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    this.ctx.strokeStyle = '#999999';
    this.ctx.lineWidth = CONSTANTS.LINE_WIDTH / this.zoom;
    this.ctx.setLineDash([5 / this.zoom, 5 / this.zoom]);

    this.ctx.beginPath();
    this.ctx.moveTo(this.tempFromDevice.x, this.tempFromDevice.y);

    this.tempPoints.forEach(point => {
      this.ctx.lineTo(point.x, point.y);
    });

    if (currentPoint) {
      this.ctx.lineTo(currentPoint.x, currentPoint.y);
    }

    this.ctx.stroke();

    this.ctx.restore();
  }

  /**
   * 機器名を描画（最前面）
   */
  drawDeviceLabels() {
    // showDeviceLabels設定がオフの場合は表示しない
    if (!this.projectManager.settings.showDeviceLabels) {
      return;
    }

    const devices = this.projectManager.deviceManager.getAllDevices();
    // 電源アウトレットとLANパッチは名前を表示しない
    const labeledDevices = devices.filter(device =>
      device.type !== 'power_outlet' && device.type !== 'lan_patch' && device.name
    );

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    // ラベル枠の大きさを測り、重ならない位置を決める
    // ponytail: 描画のたびに再計算する。機器が増えて重くなったら、機器・配線・ズームの変化時だけ計算する
    this.ctx.font = `${12 / this.zoom}px sans-serif`;
    const padding = 4 / this.zoom;
    const labels = labeledDevices.map(device => ({
      id: device.id,
      x: device.x,
      y: device.y,
      w: this.ctx.measureText(device.name).width + padding * 2,
      h: 14 / this.zoom + padding * 2
    }));
    const layout = layoutLabels(labels, this.getLabelObstacles(devices), {
      iconRadius: CONSTANTS.DEVICE_ICON_SIZE / 2,
      gap: 1 / this.zoom,
      rings: CONSTANTS.LABEL_LAYOUT_RINGS
    });

    // 引き出し線はラベルの下に描く
    labeledDevices.forEach(device => {
      const rect = layout.get(device.id);
      if (rect.leader) {
        this.drawLabelLeader(device, rect);
      }
    });

    // 選択されていないデバイスを先に描画
    labeledDevices.forEach(device => {
      if (device.id === this.selectedDeviceId) {
        return; // 選択デバイスはスキップ
      }
      this.drawDeviceLabel(device, layout.get(device.id));
    });

    // 選択されたデバイスを最後に描画（最前面）
    const selectedDevice = labeledDevices.find(device => device.id === this.selectedDeviceId);
    if (selectedDevice) {
      this.drawDeviceLabel(selectedDevice, layout.get(selectedDevice.id));
    }

    this.ctx.restore();
  }

  /**
   * 機器ラベルが避ける対象を集める
   * @param {Array} devices - 全機器
   * @returns {{rects: Array, segments: Array}} 機器マークと配線ラベルの矩形、配線の線分
   */
  getLabelObstacles(devices) {
    const half = CONSTANTS.DEVICE_ICON_SIZE / 2;
    const rects = devices.map(device => ({
      x: device.x - half,
      y: device.y - half,
      w: half * 2,
      h: half * 2
    }));
    const segments = [];

    // 注釈の枠も避ける
    this.projectManager.annotationManager.getAllAnnotations().forEach(annotation => {
      rects.push(this.getAnnotationRect(annotation));
    });

    const deviceManager = this.projectManager.deviceManager;
    this.projectManager.cableManager.getAllCables().forEach(cable => {
      const fromDevice = deviceManager.getDeviceById(cable.fromDeviceId);
      const toDevice = deviceManager.getDeviceById(cable.toDeviceId);

      if (!fromDevice || !toDevice) {
        return;
      }

      const waypoints = cable.mode === 'detailed' && cable.waypoints ? cable.waypoints : [];
      const points = [fromDevice, ...waypoints, toDevice];
      for (let i = 1; i < points.length; i++) {
        segments.push({ x1: points[i - 1].x, y1: points[i - 1].y, x2: points[i].x, y2: points[i].y });
      }

      if (this.projectManager.settings.showCableLabels) {
        rects.push(this.getCableLabelRect(cable, fromDevice, toDevice));
      }
    });

    return { rects, segments };
  }

  /**
   * 機器マークと離れたラベルを結ぶ引き出し線（点線）を描画
   * @param {Object} device - 機器
   * @param {{x: number, y: number, w: number, h: number}} rect - ラベル枠
   */
  drawLabelLeader(device, rect) {
    // ラベル枠上で機器に最も近い点
    const toX = Math.min(Math.max(device.x, rect.x), rect.x + rect.w);
    const toY = Math.min(Math.max(device.y, rect.y), rect.y + rect.h);
    const length = Math.hypot(toX - device.x, toY - device.y);
    const radius = CONSTANTS.DEVICE_ICON_SIZE / 2;

    if (length <= radius) {
      return;
    }

    // 機器マークの縁から引く
    this.ctx.strokeStyle = '#666666';
    this.ctx.lineWidth = 1 / this.zoom;
    this.ctx.setLineDash([3 / this.zoom, 3 / this.zoom]);
    this.ctx.beginPath();
    this.ctx.moveTo(
      device.x + (toX - device.x) * radius / length,
      device.y + (toY - device.y) * radius / length
    );
    this.ctx.lineTo(toX, toY);
    this.ctx.stroke();
    this.ctx.setLineDash([]);
  }

  /**
   * 個別の機器ラベルを描画
   * @param {Object} device - 機器
   * @param {{x: number, y: number, w: number, h: number}} rect - ラベル枠
   */
  drawDeviceLabel(device, rect) {
    this.drawLabelBox(device.name, rect, device.id === this.selectedDeviceId, '#000000');
  }

  /**
   * 白背景・枠線付きのラベルを描画（機器ラベルと注釈で共用）
   * @param {string} text - 表示する文字列
   * @param {{x: number, y: number, w: number, h: number}} rect - ラベル枠
   * @param {boolean} isSelected - 選択中かどうか
   * @param {string} textColor - 文字色
   */
  drawLabelBox(text, rect, isSelected, textColor) {
    // 白背景を描画
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    // 枠線を描画（選択されている場合は赤、そうでなければ黒）
    this.ctx.strokeStyle = isSelected ? '#FF0000' : '#000000';
    this.ctx.lineWidth = (isSelected ? 2 : 1) / this.zoom;
    this.ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    // 文字列を表示
    this.ctx.fillStyle = textColor;
    this.ctx.font = `${12 / this.zoom}px sans-serif`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'top';
    this.ctx.fillText(text, rect.x + rect.w / 2, rect.y + 4 / this.zoom);
  }

  /**
   * 注釈の枠の矩形を取得（注釈の座標が枠の左端中央で、文字数に応じて右へ伸びる）
   * @param {Object} annotation - 注釈
   * @returns {{x: number, y: number, w: number, h: number}} 矩形
   */
  getAnnotationRect(annotation) {
    const padding = 4 / this.zoom;

    this.ctx.save();
    this.ctx.font = `${12 / this.zoom}px sans-serif`;
    const w = this.ctx.measureText(annotation.text).width + padding * 2;
    this.ctx.restore();
    const h = 14 / this.zoom + padding * 2;

    return { x: annotation.x, y: annotation.y - h / 2, w, h };
  }

  /**
   * 指定座標にある注釈を取得（重なっている場合は後から置いた方）
   * @param {number} x - X座標
   * @param {number} y - Y座標
   * @returns {Object|null} 注釈オブジェクト
   */
  getAnnotationAt(x, y) {
    const annotations = this.projectManager.annotationManager.getAllAnnotations();

    for (let i = annotations.length - 1; i >= 0; i--) {
      const rect = this.getAnnotationRect(annotations[i]);
      if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
        return annotations[i];
      }
    }

    return null;
  }

  /**
   * 注釈を描画
   */
  drawAnnotations() {
    const annotations = this.projectManager.annotationManager.getAllAnnotations();

    this.ctx.save();
    this.ctx.translate(this.panX, this.panY);
    this.ctx.scale(this.zoom, this.zoom);

    annotations.forEach(annotation => {
      this.drawLabelBox(
        annotation.text,
        this.getAnnotationRect(annotation),
        annotation.id === this.selectedAnnotationId,
        CONSTANTS.ANNOTATION_TEXT_COLOR
      );
    });

    this.ctx.restore();
  }

  /**
   * 凡例を描画
   */
  drawLegend() {
    if (!this.projectManager.settings.showLegend) {
      return;
    }

    const devices = this.projectManager.deviceManager.getAllDevices();
    const cables = this.projectManager.cableManager.getAllCables();

    // デバイスタイプとケーブルタイプを収集
    const deviceTypes = new Map();
    const cableTypes = new Map();

    devices.forEach(device => {
      const key = device.type;
      if (!deviceTypes.has(key)) {
        let typeName = device.type === 'custom' && device.customTypeName
          ? device.customTypeName
          : CONSTANTS.DEVICE_TYPE_NAMES[device.type];

        deviceTypes.set(key, {
          name: typeName,
          color: device.color,
          type: device.type,
          shape: device.type === 'power_outlet' || device.type === 'lan_patch'
            ? 'square'
            : device.type === 'custom'
              ? 'triangle'
              : 'circle'
        });
      }
    });

    cables.forEach(cable => {
      let typeName = cable.cableType || 'LAN';
      if (cable.cableType === 'Custom' && cable.customTypeName) {
        typeName = cable.customTypeName;
      }

      if (!cableTypes.has(typeName)) {
        cableTypes.set(typeName, {
          name: typeName,
          color: cable.color
        });
      }
    });

    // 凡例を描画
    this.ctx.save();

    const startX = 10;
    const startY = 10;
    const lineHeight = 25;
    const iconSize = 16;
    let currentY = startY;

    // 背景
    const totalItems = deviceTypes.size + cableTypes.size + 2; // +2 for headers
    const legendHeight = totalItems * lineHeight + 20;
    const legendWidth = 200;

    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    this.ctx.fillRect(startX, startY, legendWidth, legendHeight);
    this.ctx.strokeStyle = '#000000';
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(startX, startY, legendWidth, legendHeight);

    // デバイスセクション
    if (deviceTypes.size > 0) {
      currentY += 15;
      this.ctx.fillStyle = '#000000';
      this.ctx.font = 'bold 14px sans-serif';
      this.ctx.textAlign = 'left';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText('Devices', startX + 10, currentY);
      currentY += lineHeight;

      deviceTypes.forEach((info, key) => {
        // アイコンを描画
        const iconX = startX + 20;
        const iconY = currentY;

        this.ctx.fillStyle = info.color;

        if (info.shape === 'square') {
          const halfSize = iconSize / 2;
          this.ctx.fillRect(iconX - halfSize, iconY - halfSize, iconSize, iconSize);
          this.ctx.strokeStyle = '#000000';
          this.ctx.lineWidth = 1;
          this.ctx.strokeRect(iconX - halfSize, iconY - halfSize, iconSize, iconSize);
        } else if (info.shape === 'triangle') {
          const halfSize = iconSize / 2;
          this.ctx.beginPath();
          this.ctx.moveTo(iconX, iconY - halfSize);
          this.ctx.lineTo(iconX - halfSize, iconY + halfSize);
          this.ctx.lineTo(iconX + halfSize, iconY + halfSize);
          this.ctx.closePath();
          this.ctx.fill();
          this.ctx.strokeStyle = '#000000';
          this.ctx.lineWidth = 1;
          this.ctx.stroke();
        } else {
          this.ctx.beginPath();
          this.ctx.arc(iconX, iconY, iconSize / 2, 0, Math.PI * 2);
          this.ctx.fill();
          this.ctx.strokeStyle = '#000000';
          this.ctx.lineWidth = 1;
          this.ctx.stroke();
        }

        // テキストを描画
        this.ctx.fillStyle = '#000000';
        this.ctx.font = '12px sans-serif';
        this.ctx.fillText(info.name, startX + 45, currentY);

        currentY += lineHeight;
      });
    }

    // ケーブルセクション
    if (cableTypes.size > 0) {
      currentY += 5;
      this.ctx.fillStyle = '#000000';
      this.ctx.font = 'bold 14px sans-serif';
      this.ctx.fillText('Cables', startX + 10, currentY);
      currentY += lineHeight;

      cableTypes.forEach((info, typeName) => {
        // 線を描画
        const lineX1 = startX + 15;
        const lineX2 = startX + 35;
        const lineY = currentY;

        this.ctx.strokeStyle = info.color;
        this.ctx.lineWidth = 3;
        this.ctx.beginPath();
        this.ctx.moveTo(lineX1, lineY);
        this.ctx.lineTo(lineX2, lineY);
        this.ctx.stroke();

        // テキストを描画
        this.ctx.fillStyle = '#000000';
        this.ctx.font = '12px sans-serif';
        this.ctx.fillText(info.name, startX + 45, currentY);

        currentY += lineHeight;
      });
    }

    this.ctx.restore();
  }

  /**
   * 全体を描画
   */
  render() {
    this.clear();
    this.drawBackground();
    this.drawGrid();
    this.drawScale();
    this.drawCables();
    this.drawDevices();
    this.drawDeviceLabels();
    this.drawAnnotations();
    this.drawLegend();
  }

  /**
   * スクリーンショットを取得
   * @returns {string} Data URL
   */
  captureScreenshot() {
    return this.canvas.toDataURL('image/png');
  }
}
