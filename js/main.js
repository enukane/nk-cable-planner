import { DeviceManager } from './devices.js';
import { CableManager } from './cables.js';
import { AnnotationManager } from './annotations.js';
import { ProjectManager } from './project.js';
import { StorageManager } from './storage.js';
import { CanvasRenderer } from './canvas.js';
import { CONSTANTS, ERROR_MESSAGES } from './constants.js';
import { constrainToOrthogonal } from './utils.js';

/**
 * アプリケーションメインクラス
 */
class Application {
  constructor() {
    // マネージャー初期化
    this.deviceManager = new DeviceManager();
    this.cableManager = new CableManager();
    this.annotationManager = new AnnotationManager();
    this.projectManager = new ProjectManager(this.deviceManager, this.cableManager, this.annotationManager);
    this.storageManager = new StorageManager();

    // Canvas初期化
    this.canvas = document.getElementById('main-canvas');
    this.renderer = new CanvasRenderer(this.canvas, this.projectManager);

    // アプリケーション状態
    this.state = {
      currentMode: CONSTANTS.MODES.VIEW,
      selectedDeviceType: 'router',
      selectedCableType: 'LAN',
      isDragging: false,
      isSpacePressed: false,
      dragStartX: 0,
      dragStartY: 0,
      tempPoints: [],
      tempFromDevice: null,
      currentMousePos: null
    };

    // イベントハンドラをバインド
    this.bindEvents();

    // ローカルストレージから復元
    this.loadFromLocalStorage();

    // 初回描画
    this.render();
    this.updateUI();
  }

  /**
   * イベントハンドラをバインド
   */
  bindEvents() {
    // メニューボタン
    document.getElementById('btn-new').addEventListener('click', () => this.handleNew());
    document.getElementById('btn-export').addEventListener('click', () => this.handleExport());
    document.getElementById('btn-import').addEventListener('click', () => this.handleImport());
    document.getElementById('btn-projects').addEventListener('click', () => this.handleProjects());
    document.getElementById('projects-save-form').addEventListener('submit', (e) => this.handleProjectSave(e));
    document.getElementById('btn-projects-close').addEventListener('click', () => document.getElementById('projects-dialog').close());
    document.getElementById('btn-screenshot').addEventListener('click', () => this.handleScreenshot());
    document.getElementById('btn-csv').addEventListener('click', () => this.handleCSV());

    // ツールボタン
    document.getElementById('btn-load-image').addEventListener('click', () => this.handleLoadImage());
    document.getElementById('btn-pan').addEventListener('click', () => this.setMode(CONSTANTS.MODES.PAN));
    document.getElementById('btn-scale').addEventListener('click', () => this.setMode(CONSTANTS.MODES.SCALE));
    document.getElementById('btn-device').addEventListener('click', () => this.setMode(CONSTANTS.MODES.DEVICE));
    document.getElementById('btn-annotation').addEventListener('click', () => this.setMode(CONSTANTS.MODES.ANNOTATION));
    document.getElementById('btn-cable-detail').addEventListener('click', () => this.setMode(CONSTANTS.MODES.CABLE_DETAIL));
    document.getElementById('btn-cable-detail-ortho').addEventListener('click', () => this.setMode(CONSTANTS.MODES.CABLE_DETAIL_ORTHO));
    document.getElementById('btn-cable-simple').addEventListener('click', () => this.setMode(CONSTANTS.MODES.CABLE_SIMPLE));
    document.getElementById('btn-delete').addEventListener('click', () => this.setMode(CONSTANTS.MODES.DELETE));

    // 機器タイプ選択
    document.querySelectorAll('input[name="device-type"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        this.state.selectedDeviceType = e.target.value;
      });
    });

    // ケーブルタイプ選択
    document.querySelectorAll('input[name="cable-type"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        this.state.selectedCableType = e.target.value;
      });
    });

    // ズームコントロール
    document.getElementById('btn-zoom-in').addEventListener('click', () => this.handleZoomIn());
    document.getElementById('btn-zoom-out').addEventListener('click', () => this.handleZoomOut());
    document.getElementById('btn-zoom-reset').addEventListener('click', () => this.handleZoomReset());
    document.getElementById('btn-zoom-fit').addEventListener('click', () => this.handleZoomFit());

    // 設定変更
    document.getElementById('margin-rate').addEventListener('change', (e) => this.handleSettingsChange());
    document.querySelectorAll('input[name="rounding"]').forEach(radio => {
      radio.addEventListener('change', () => this.handleSettingsChange());
    });
    document.getElementById('show-device-labels').addEventListener('change', () => this.handleSettingsChange());
    document.getElementById('show-cable-labels').addEventListener('change', () => this.handleSettingsChange());
    document.getElementById('show-grid').addEventListener('change', () => this.handleSettingsChange());
    document.getElementById('show-legend').addEventListener('change', () => this.handleSettingsChange());

    // タブ切替
    document.getElementById('tab-devices').addEventListener('click', () => this.switchTab('devices'));
    document.getElementById('tab-cables').addEventListener('click', () => this.switchTab('cables'));
    document.getElementById('tab-summary').addEventListener('click', () => this.switchTab('summary'));

    // ファイル入力
    document.getElementById('image-file-input').addEventListener('change', (e) => this.handleImageFile(e));
    document.getElementById('project-file-input').addEventListener('change', (e) => this.handleProjectFile(e));

    // Canvas イベント
    this.canvas.addEventListener('mousedown', (e) => this.handleCanvasMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.handleCanvasMouseMove(e));
    this.canvas.addEventListener('mouseup', (e) => this.handleCanvasMouseUp(e));
    this.canvas.addEventListener('wheel', (e) => this.handleCanvasWheel(e));
    this.canvas.addEventListener('dblclick', (e) => this.handleCanvasDoubleClick(e));

    // キーボードイベント
    document.addEventListener('keydown', (e) => this.handleKeyDown(e));
    document.addEventListener('keyup', (e) => this.handleKeyUp(e));
  }

  /**
   * モード切替
   */
  setMode(mode) {
    this.state.currentMode = mode;

    // ツールボタンのアクティブ状態を更新
    document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));

    const modeButtonMap = {
      [CONSTANTS.MODES.PAN]: 'btn-pan',
      [CONSTANTS.MODES.SCALE]: 'btn-scale',
      [CONSTANTS.MODES.DEVICE]: 'btn-device',
      [CONSTANTS.MODES.ANNOTATION]: 'btn-annotation',
      [CONSTANTS.MODES.CABLE_DETAIL]: 'btn-cable-detail',
      [CONSTANTS.MODES.CABLE_DETAIL_ORTHO]: 'btn-cable-detail-ortho',
      [CONSTANTS.MODES.CABLE_SIMPLE]: 'btn-cable-simple',
      [CONSTANTS.MODES.DELETE]: 'btn-delete'
    };

    if (modeButtonMap[mode]) {
      document.getElementById(modeButtonMap[mode]).classList.add('active');
    }

    // 機器タイプセレクターの表示切替
    const deviceTypeSelector = document.getElementById('device-type-selector');
    deviceTypeSelector.style.display = mode === CONSTANTS.MODES.DEVICE ? 'flex' : 'none';

    // ケーブルタイプセレクターの表示切替
    const cableTypeSelector = document.getElementById('cable-type-selector');
    const isCableMode = mode === CONSTANTS.MODES.CABLE_DETAIL ||
                        mode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO ||
                        mode === CONSTANTS.MODES.CABLE_SIMPLE;
    cableTypeSelector.style.display = isCableMode ? 'flex' : 'none';

    // 配線作成をキャンセル
    this.state.tempPoints = [];
    this.state.tempFromDevice = null;

    this.render();
  }

  /**
   * 画像読込
   */
  handleLoadImage() {
    document.getElementById('image-file-input').click();
  }

  /**
   * 画像ファイル読込
   */
  async handleImageFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    // ファイルサイズチェック
    if (file.size > 10 * 1024 * 1024) {
      alert(ERROR_MESSAGES.IMAGE_TOO_LARGE);
      return;
    }

    try {
      const imageData = await this.storageManager.readImageFile(file);
      this.projectManager.setImage(imageData.dataUrl, imageData.width, imageData.height);
      this.renderer.backgroundImage = null; // キャッシュクリア
      this.saveToLocalStorage();
      this.render();
    } catch (error) {
      alert(ERROR_MESSAGES.IMAGE_LOAD_FAILED);
      console.error(error);
    }

    // 入力をリセット
    event.target.value = '';
  }

  /**
   * Canvas マウスダウン
   */
  handleCanvasMouseDown(event) {
    const rect = this.canvas.getBoundingClientRect();
    const canvasX = event.clientX - rect.left;
    const canvasY = event.clientY - rect.top;
    const realPos = this.renderer.canvasToReal(canvasX, canvasY);

    // 注釈の選択はクリックのたびに外す（注釈をクリックした場合は下で選択し直す）
    if (this.renderer.selectedAnnotationId) {
      this.renderer.selectedAnnotationId = null;
      this.render();
    }

    // PANモードの場合、まずデバイスをチェック
    if (this.state.currentMode === CONSTANTS.MODES.PAN) {
      const device = this.deviceManager.getDeviceAtPosition(realPos.x, realPos.y, CONSTANTS.DEVICE_ICON_SIZE / 2);
      if (device) {
        // デバイスを選択
        this.renderer.selectedDeviceId = device.id;
        this.render();
        this.updateUI();
        return;
      }
      // デバイス以外をクリックした場合はパン開始
      this.state.isDragging = true;
      this.state.dragStartX = event.clientX - this.renderer.panX;
      this.state.dragStartY = event.clientY - this.renderer.panY;
      this.canvas.classList.add('panning');
      return;
    }

    if (this.state.isSpacePressed || event.button === 1) {
      // パン開始
      this.state.isDragging = true;
      this.state.dragStartX = event.clientX - this.renderer.panX;
      this.state.dragStartY = event.clientY - this.renderer.panY;
      this.canvas.classList.add('panning');
      return;
    }

    if (this.state.currentMode === CONSTANTS.MODES.SCALE) {
      this.handleScaleClick(realPos);
    } else if (this.state.currentMode === CONSTANTS.MODES.DEVICE) {
      this.handleDeviceClick(realPos);
    } else if (this.state.currentMode === CONSTANTS.MODES.ANNOTATION) {
      this.handleAnnotationClick(realPos);
    } else if (this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL ||
               this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO ||
               this.state.currentMode === CONSTANTS.MODES.CABLE_SIMPLE) {
      this.handleCableClick(realPos);
    } else if (this.state.currentMode === CONSTANTS.MODES.DELETE) {
      this.handleDeleteClick(realPos);
    } else {
      // VIEW モード: 注釈か機器をドラッグ（注釈は機器ラベルより手前に描かれるので先に判定）
      const annotation = this.renderer.getAnnotationAt(realPos.x, realPos.y);
      if (annotation) {
        this.state.isDragging = true;
        this.state.draggedAnnotation = annotation;
        // つかんだ位置と注釈の基準点（左端中央）のずれを保ち、ドラッグ開始時に枠が飛ばないようにする
        this.state.dragStartX = annotation.x - realPos.x;
        this.state.dragStartY = annotation.y - realPos.y;
        this.renderer.selectedAnnotationId = annotation.id;
        this.renderer.selectedDeviceId = null;
        this.renderer.selectedCableId = null;
        this.render();
        this.updateUI();
        return;
      }

      const device = this.deviceManager.getDeviceAtPosition(realPos.x, realPos.y, CONSTANTS.DEVICE_ICON_SIZE / 2);
      if (device) {
        this.state.isDragging = true;
        this.state.draggedDevice = device;
        this.renderer.selectedDeviceId = device.id;
        this.render();
        this.updateUI();
      }
    }
  }

  /**
   * Canvas マウス移動
   */
  handleCanvasMouseMove(event) {
    const rect = this.canvas.getBoundingClientRect();
    const canvasX = event.clientX - rect.left;
    const canvasY = event.clientY - rect.top;
    const realPos = this.renderer.canvasToReal(canvasX, canvasY);

    this.state.currentMousePos = realPos;

    if (this.state.isDragging) {
      if (this.state.draggedAnnotation) {
        // 注釈をドラッグ中
        this.annotationManager.moveAnnotation(
          this.state.draggedAnnotation.id,
          realPos.x + this.state.dragStartX,
          realPos.y + this.state.dragStartY
        );
        this.render();
      } else if (this.state.draggedDevice) {
        // 機器をドラッグ中
        this.deviceManager.moveDevice(this.state.draggedDevice.id, realPos.x, realPos.y);
        this.render();
      } else {
        // パン中
        this.renderer.panX = event.clientX - this.state.dragStartX;
        this.renderer.panY = event.clientY - this.state.dragStartY;
        this.render();
      }
    } else if ((this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL ||
                this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO) &&
               this.state.tempFromDevice) {
      // 配線作成中のプレビュー
      this.render();
      this.renderer.tempFromDevice = this.state.tempFromDevice;
      this.renderer.tempPoints = this.state.tempPoints;

      // 直交モードの場合は制約を適用
      let previewPos = realPos;
      if (this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO) {
        const lastPoint = this.state.tempPoints.length > 0
          ? this.state.tempPoints[this.state.tempPoints.length - 1]
          : this.state.tempFromDevice;
        previewPos = constrainToOrthogonal(lastPoint, realPos);
      }

      this.renderer.drawTempCable(previewPos);
    }
  }

  /**
   * Canvas マウスアップ
   */
  handleCanvasMouseUp(event) {
    if (this.state.isDragging && (this.state.draggedDevice || this.state.draggedAnnotation)) {
      // 機器・注釈の移動完了
      this.saveToLocalStorage();
    }

    this.state.isDragging = false;
    this.state.draggedDevice = null;
    this.state.draggedAnnotation = null;
    this.canvas.classList.remove('panning');
  }

  /**
   * Canvas ホイール（ズーム）
   */
  handleCanvasWheel(event) {
    event.preventDefault();

    if (event.deltaY < 0) {
      this.renderer.zoomIn();
    } else {
      this.renderer.zoomOut();
    }

    this.updateZoomDisplay();
    this.render();
  }

  /**
   * Canvas ダブルクリック
   */
  handleCanvasDoubleClick(event) {
    if ((this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL ||
         this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO) &&
        this.state.tempFromDevice) {
      // 詳細配線完了
      this.finishDetailedCable();
    } else if (this.state.currentMode === CONSTANTS.MODES.VIEW ||
               this.state.currentMode === CONSTANTS.MODES.PAN) {
      // 注釈の文字を編集
      const rect = this.canvas.getBoundingClientRect();
      const realPos = this.renderer.canvasToReal(event.clientX - rect.left, event.clientY - rect.top);
      const annotation = this.renderer.getAnnotationAt(realPos.x, realPos.y);
      if (annotation) {
        this.editAnnotation(annotation);
      }
    }
  }

  /**
   * キーダウン
   */
  handleKeyDown(event) {
    if (event.key === ' ') {
      event.preventDefault();
      this.state.isSpacePressed = true;
      if (!this.state.isDragging) {
        this.canvas.style.cursor = 'grab';
      }
    } else if (event.key === 'Escape') {
      // 配線作成キャンセル
      this.state.tempPoints = [];
      this.state.tempFromDevice = null;
      this.render();
    } else if (event.key === 'Enter' && (this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL ||
                                          this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO)) {
      // 詳細配線完了
      this.finishDetailedCable();
    } else if (event.key === 'Delete' && this.renderer.selectedAnnotationId) {
      // 選択注釈を削除
      this.deleteAnnotation(this.renderer.selectedAnnotationId);
    } else if (event.key === 'Delete' && this.renderer.selectedDeviceId) {
      // 選択機器を削除
      this.deleteDevice(this.renderer.selectedDeviceId);
    } else if (event.key === 'Delete' && this.renderer.selectedCableId) {
      // 選択配線を削除
      this.deleteCable(this.renderer.selectedCableId);
    }
  }

  /**
   * キーアップ
   */
  handleKeyUp(event) {
    if (event.key === ' ') {
      this.state.isSpacePressed = false;
      if (!this.state.isDragging) {
        this.canvas.style.cursor = 'crosshair';
      }
    }
  }

  /**
   * スケールクリック処理
   */
  handleScaleClick(pos) {
    if (!this.projectManager.scale) {
      // 始点設定
      this.projectManager.scale = { x1: pos.x, y1: pos.y };
    } else if (!this.projectManager.scale.x2) {
      // 終点設定＆実長入力
      this.projectManager.scale.x2 = pos.x;
      this.projectManager.scale.y2 = pos.y;
      this.showScaleDialog();
    }
  }

  /**
   * Show scale dialog
   */
  showScaleDialog() {
    const realLength = prompt('Enter the actual length in meters:');
    if (realLength && parseFloat(realLength) > 0) {
      const scale = this.projectManager.scale;
      this.projectManager.setScale(scale.x1, scale.y1, scale.x2, scale.y2, parseFloat(realLength));

      // Enable cable buttons
      document.getElementById('btn-cable-detail').disabled = false;
      document.getElementById('btn-cable-detail-ortho').disabled = false;
      document.getElementById('btn-cable-simple').disabled = false;

      this.saveToLocalStorage();
      this.render();
      this.updateUI();
    } else {
      this.projectManager.scale = null;
      alert(ERROR_MESSAGES.SCALE_INVALID);
    }
  }

  /**
   * Show custom device dialog
   */
  showCustomDeviceDialog(pos) {
    const typeName = prompt('Enter device type name (e.g., Camera, Sensor):');
    if (!typeName) return;

    const deviceName = prompt('Enter device name (leave empty for auto-generation):');
    if (deviceName === null) return;

    // 色選択
    const colorOptions = CONSTANTS.CUSTOM_DEVICE_COLORS.map((c, i) =>
      `${i + 1}. ${c.name} (${c.code})`
    ).join('\n');
    const colorChoice = prompt(`Select color (1-${CONSTANTS.CUSTOM_DEVICE_COLORS.length}):\n${colorOptions}`, '1');
    if (colorChoice === null) return;

    const colorIndex = parseInt(colorChoice) - 1;
    const color = (colorIndex >= 0 && colorIndex < CONSTANTS.CUSTOM_DEVICE_COLORS.length)
      ? CONSTANTS.CUSTOM_DEVICE_COLORS[colorIndex].code
      : CONSTANTS.CUSTOM_DEVICE_COLORS[0].code;

    const device = this.deviceManager.addDevice(
      'custom',
      pos.x,
      pos.y,
      deviceName || undefined,
      color,
      typeName
    );

    this.renderer.selectedDeviceId = device.id;
    this.saveToLocalStorage();
    this.render();
    this.updateUI();
  }

  /**
   * Handle edit custom device
   */
  handleEditCustomDevice(deviceId) {
    const device = this.deviceManager.getDeviceById(deviceId);
    if (!device || device.type !== 'custom') return;

    const newTypeName = prompt('Enter device type name:', device.customTypeName || '');
    if (newTypeName === null) return;

    const newDeviceName = prompt('Enter device name:', device.name || '');
    if (newDeviceName === null) return;

    // 現在の色のインデックスを見つける
    const currentColorIndex = CONSTANTS.CUSTOM_DEVICE_COLORS.findIndex(c => c.code === device.color);
    const defaultChoice = currentColorIndex >= 0 ? (currentColorIndex + 1).toString() : '1';

    // 色選択
    const colorOptions = CONSTANTS.CUSTOM_DEVICE_COLORS.map((c, i) =>
      `${i + 1}. ${c.name} (${c.code})`
    ).join('\n');
    const colorChoice = prompt(`Select color (1-${CONSTANTS.CUSTOM_DEVICE_COLORS.length}):\n${colorOptions}`, defaultChoice);
    if (colorChoice === null) return;

    const colorIndex = parseInt(colorChoice) - 1;
    const newColor = (colorIndex >= 0 && colorIndex < CONSTANTS.CUSTOM_DEVICE_COLORS.length)
      ? CONSTANTS.CUSTOM_DEVICE_COLORS[colorIndex].code
      : device.color;

    this.deviceManager.updateCustomDevice(
      deviceId,
      newDeviceName,
      newTypeName,
      newColor
    );

    this.saveToLocalStorage();
    this.render();
    this.updateUI();
  }

  /**
   * Handle device placement click
   */
  handleDeviceClick(pos) {
    // カスタムデバイスの場合はモーダルを表示
    if (this.state.selectedDeviceType === 'custom') {
      this.showCustomDeviceDialog(pos);
      return;
    }

    let name;

    // 電源アウトレットまたはLANパッチの場合は名前入力をスキップ
    if (this.state.selectedDeviceType === 'power_outlet' || this.state.selectedDeviceType === 'lan_patch') {
      name = undefined;
    } else {
      name = prompt('Enter device name (leave empty for auto-generation):');
      if (name === null) return; // Cancel
    }

    const device = this.deviceManager.addDevice(
      this.state.selectedDeviceType,
      pos.x,
      pos.y,
      name || undefined
    );

    this.renderer.selectedDeviceId = device.id;
    this.saveToLocalStorage();
    this.render();
    this.updateUI();
  }

  /**
   * 配線クリック処理
   */
  handleCableClick(pos) {
    if (!this.projectManager.hasScale()) {
      alert(ERROR_MESSAGES.SCALE_NOT_SET);
      return;
    }

    const device = this.deviceManager.getDeviceAtPosition(pos.x, pos.y, CONSTANTS.DEVICE_ICON_SIZE / 2);

    if (!device) {
      // 機器以外をクリック
      if ((this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL ||
           this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO) &&
          this.state.tempFromDevice) {
        // ウェイポイント追加
        let waypointPos = pos;

        // 直交モードの場合は制約を適用
        if (this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO) {
          const lastPoint = this.state.tempPoints.length > 0
            ? this.state.tempPoints[this.state.tempPoints.length - 1]
            : this.state.tempFromDevice;
          waypointPos = constrainToOrthogonal(lastPoint, pos);
        }

        this.state.tempPoints.push(waypointPos);
        this.render();
      }
      return;
    }

    if (!this.state.tempFromDevice) {
      // 始点設定
      this.state.tempFromDevice = device;
      this.renderer.selectedDeviceId = device.id;
      this.render();
    } else {
      // Set end device
      if (device.id === this.state.tempFromDevice.id) {
        alert('Cannot connect to the same device');
        return;
      }

      if (this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL ||
          this.state.currentMode === CONSTANTS.MODES.CABLE_DETAIL_ORTHO) {
        this.finishDetailedCable(device);
      } else {
        this.finishSimpleCable(device);
      }
    }
  }

  /**
   * Finish detailed cable
   */
  finishDetailedCable(toDevice = null) {
    if (!toDevice && this.state.currentMousePos) {
      toDevice = this.deviceManager.getDeviceAtPosition(
        this.state.currentMousePos.x,
        this.state.currentMousePos.y,
        CONSTANTS.DEVICE_ICON_SIZE / 2
      );
    }

    if (!toDevice || toDevice.id === this.state.tempFromDevice.id) {
      return;
    }

    // 選択されたケーブルタイプを取得
    const { color, cableType, customTypeName } = this.getSelectedCableTypeInfo();

    // 自動生成された名前を使用
    this.cableManager.addDetailedCable(
      this.state.tempFromDevice.id,
      toDevice.id,
      this.state.tempPoints,
      null, // 自動生成
      this.deviceManager,
      this.projectManager.scale.pixelPerMeter,
      color,
      cableType,
      customTypeName
    );

    this.state.tempPoints = [];
    this.state.tempFromDevice = null;
    this.renderer.selectedDeviceId = null;

    this.saveToLocalStorage();
    this.render();
    this.updateUI();
  }

  /**
   * Get selected cable type information
   */
  getSelectedCableTypeInfo() {
    const selectedType = this.state.selectedCableType;

    // Customタイプの場合はプロンプトで入力
    if (selectedType === 'Custom') {
      const customTypeName = prompt('Enter custom cable type name (e.g., HDMI, USB):');
      if (!customTypeName) {
        // キャンセルされた場合はLANをデフォルトに
        return {
          color: CONSTANTS.CABLE_TYPES[0].color,
          cableType: CONSTANTS.CABLE_TYPES[0].name,
          customTypeName: null
        };
      }

      // カスタムカラー選択
      const colorOptions = CONSTANTS.CUSTOM_CABLE_COLORS.map((c, i) =>
        `${i + 1}. ${c.name} (${c.code})`
      ).join('\n');
      const colorChoice = prompt(`Select color (1-${CONSTANTS.CUSTOM_CABLE_COLORS.length}):\n${colorOptions}`, '1');

      const colorIndex = parseInt(colorChoice) - 1;
      const color = (colorIndex >= 0 && colorIndex < CONSTANTS.CUSTOM_CABLE_COLORS.length)
        ? CONSTANTS.CUSTOM_CABLE_COLORS[colorIndex].code
        : CONSTANTS.CUSTOM_CABLE_COLORS[0].code;

      return {
        color,
        cableType: 'Custom',
        customTypeName
      };
    }

    // プリセットタイプの場合
    const cableType = CONSTANTS.CABLE_TYPES.find(t => t.name === selectedType);
    if (cableType) {
      return {
        color: cableType.color,
        cableType: cableType.name,
        customTypeName: null
      };
    }

    // デフォルト（LAN）
    return {
      color: CONSTANTS.CABLE_TYPES[0].color,
      cableType: CONSTANTS.CABLE_TYPES[0].name,
      customTypeName: null
    };
  }

  /**
   * Finish simple cable
   */
  finishSimpleCable(toDevice) {
    const length = prompt('Enter cable length in meters:');
    if (!length || parseFloat(length) <= 0) {
      alert(ERROR_MESSAGES.INVALID_LENGTH);
      this.state.tempFromDevice = null;
      this.render();
      return;
    }

    // 選択されたケーブルタイプを取得
    const { color, cableType, customTypeName } = this.getSelectedCableTypeInfo();

    // 自動生成された名前を使用
    this.cableManager.addSimpleCable(
      this.state.tempFromDevice.id,
      toDevice.id,
      parseFloat(length),
      null, // 自動生成
      this.deviceManager,
      color,
      cableType,
      customTypeName
    );

    this.state.tempFromDevice = null;
    this.renderer.selectedDeviceId = null;

    this.saveToLocalStorage();
    this.render();
    this.updateUI();
  }

  /**
   * 削除クリック処理
   */
  handleDeleteClick(pos) {
    const annotation = this.renderer.getAnnotationAt(pos.x, pos.y);
    if (annotation) {
      this.deleteAnnotation(annotation.id);
      return;
    }

    const device = this.deviceManager.getDeviceAtPosition(pos.x, pos.y, CONSTANTS.DEVICE_ICON_SIZE / 2);
    if (device) {
      this.deleteDevice(device.id);
    }
  }

  /**
   * 注釈クリック処理（既存の注釈の上なら編集、それ以外は新規追加）
   */
  handleAnnotationClick(pos) {
    const existing = this.renderer.getAnnotationAt(pos.x, pos.y);
    if (existing) {
      this.editAnnotation(existing);
      return;
    }

    const text = prompt('Enter note text:');
    if (!text || !text.trim()) return;

    const annotation = this.annotationManager.addAnnotation(text.trim(), pos.x, pos.y);
    this.renderer.selectedAnnotationId = annotation.id;

    this.saveToLocalStorage();
    this.render();
  }

  /**
   * 注釈の文字を編集
   */
  editAnnotation(annotation) {
    const text = prompt('Edit note text:', annotation.text);
    if (!text || !text.trim()) return;

    this.annotationManager.updateAnnotationText(annotation.id, text.trim());

    this.saveToLocalStorage();
    this.render();
  }

  /**
   * 注釈を削除
   */
  deleteAnnotation(annotationId) {
    const annotation = this.annotationManager.getAnnotationById(annotationId);
    if (!annotation) return;

    if (confirm(`Delete note "${annotation.text}"?`)) {
      this.annotationManager.removeAnnotation(annotationId);
      this.renderer.selectedAnnotationId = null;

      this.saveToLocalStorage();
      this.render();
    }
  }

  /**
   * Delete device
   */
  deleteDevice(deviceId) {
    const device = this.deviceManager.getDeviceById(deviceId);
    if (!device) return;

    if (confirm(`Delete device "${device.name}"?\nRelated cables will also be deleted.`)) {
      this.cableManager.removeCablesByDevice(deviceId);
      this.deviceManager.removeDevice(deviceId);
      this.renderer.selectedDeviceId = null;

      this.saveToLocalStorage();
      this.render();
      this.updateUI();
    }
  }

  /**
   * Delete cable
   */
  deleteCable(cableId) {
    const cable = this.cableManager.getCableById(cableId);
    if (!cable) return;

    if (confirm(`Delete cable "${cable.name}"?`)) {
      this.cableManager.removeCable(cableId);
      this.renderer.selectedCableId = null;

      this.saveToLocalStorage();
      this.render();
      this.updateUI();
    }
  }

  /**
   * 設定変更
   */
  handleSettingsChange() {
    const marginRate = parseInt(document.getElementById('margin-rate').value);
    const roundingMode = document.querySelector('input[name="rounding"]:checked').value === 'on';
    const showDeviceLabels = document.getElementById('show-device-labels').checked;
    const showCableLabels = document.getElementById('show-cable-labels').checked;
    const showGrid = document.getElementById('show-grid').checked;
    const showLegend = document.getElementById('show-legend').checked;

    this.projectManager.updateSettings({
      marginRate,
      roundingMode,
      showDeviceLabels,
      showCableLabels,
      showGrid,
      showLegend
    });

    this.saveToLocalStorage();
    this.render();
    this.updateUI();
  }

  /**
   * ズーム操作
   */
  handleZoomIn() {
    this.renderer.zoomIn();
    this.updateZoomDisplay();
    this.render();
  }

  handleZoomOut() {
    this.renderer.zoomOut();
    this.updateZoomDisplay();
    this.render();
  }

  handleZoomReset() {
    this.renderer.resetZoom();
    this.updateZoomDisplay();
    this.render();
  }

  handleZoomFit() {
    this.renderer.fitToImage();
    this.updateZoomDisplay();
    this.render();
  }

  updateZoomDisplay() {
    const percent = Math.round(this.renderer.zoom * 100);
    document.getElementById('zoom-level').textContent = `${percent}%`;
  }

  /**
   * New project
   */
  handleNew() {
    if (!confirm('Create a new project?\nUnsaved data will be lost.')) {
      return;
    }

    this.projectManager.reset();
    this.renderer.selectedDeviceId = null;
    this.renderer.selectedCableId = null;
    this.renderer.selectedAnnotationId = null;
    this.renderer.backgroundImage = null;
    this.state.tempPoints = [];
    this.state.tempFromDevice = null;

    document.getElementById('btn-cable-detail').disabled = true;
    document.getElementById('btn-cable-detail-ortho').disabled = true;
    document.getElementById('btn-cable-simple').disabled = true;

    this.currentProjectName = null;
    this.storageManager.clearLocal();
    this.render();
    this.updateUI();
  }

  /**
   * プロジェクトデータを画面に適用
   * @param {Object} data - プロジェクトデータ
   * @param {string|null} name - 名前付き保存から読み込んだ場合のプロジェクト名
   */
  applyProjectData(data, name = null) {
    this.projectManager.importData(data);
    this.currentProjectName = name;
    this.renderer.backgroundImage = null;
    this.renderer.selectedDeviceId = null;
    this.renderer.selectedCableId = null;
    this.renderer.selectedAnnotationId = null;

    // 配線ボタンは縮尺が設定済みのときだけ有効
    const noScale = !this.projectManager.hasScale();
    document.getElementById('btn-cable-detail').disabled = noScale;
    document.getElementById('btn-cable-detail-ortho').disabled = noScale;
    document.getElementById('btn-cable-simple').disabled = noScale;

    this.saveToLocalStorage();
    this.render();
    this.updateUI();
    this.updateSettingsUI();
  }

  /**
   * プロジェクト一覧ダイアログを開く
   */
  handleProjects() {
    document.getElementById('project-name').value = this.currentProjectName || '';
    this.renderProjectList();
    document.getElementById('projects-dialog').showModal();
  }

  /**
   * 現在のプロジェクトを名前を付けて保存
   */
  handleProjectSave(event) {
    event.preventDefault();

    const name = document.getElementById('project-name').value.trim();
    if (!name) return;

    const exists = this.storageManager.listNamed().some(project => project.name === name);
    if (exists && !confirm(`Overwrite project "${name}"?`)) return;

    try {
      this.storageManager.saveNamed(name, this.projectManager.exportData());
      this.currentProjectName = name;
    } catch (error) {
      alert(ERROR_MESSAGES.STORAGE_FULL);
      console.error(error);
    }

    this.renderProjectList();
  }

  /**
   * 保存済みプロジェクトの一覧を描画
   */
  renderProjectList() {
    const items = this.storageManager.listNamed().map(({ name, savedAt }) => {
      const nameEl = document.createElement('span');
      nameEl.className = 'project-name';
      nameEl.textContent = name;

      const dateEl = document.createElement('span');
      dateEl.className = 'project-date';
      dateEl.textContent = new Date(savedAt).toLocaleString();

      const loadBtn = document.createElement('button');
      loadBtn.textContent = 'Load';
      loadBtn.addEventListener('click', () => this.handleProjectLoad(name));

      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.addEventListener('click', () => this.handleProjectDelete(name));

      const li = document.createElement('li');
      li.append(nameEl, dateEl, loadBtn, deleteBtn);
      return li;
    });

    if (items.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'No saved projects';
      items.push(li);
    }

    document.getElementById('projects-list').replaceChildren(...items);
  }

  /**
   * 保存済みプロジェクトを読込
   */
  handleProjectLoad(name) {
    if (!confirm(`Load project "${name}"?\nUnsaved data will be lost.`)) return;

    const data = this.storageManager.loadNamed(name);
    try {
      this.applyProjectData(data, name);
      document.getElementById('projects-dialog').close();
    } catch (error) {
      alert(ERROR_MESSAGES.FILE_PARSE_ERROR);
      console.error(error);
    }
  }

  /**
   * 保存済みプロジェクトを削除
   */
  handleProjectDelete(name) {
    if (!confirm(`Delete project "${name}"?`)) return;

    this.storageManager.deleteNamed(name);
    this.renderProjectList();
  }

  /**
   * エクスポート
   */
  handleExport() {
    const data = this.projectManager.exportData();
    const filename = this.storageManager.generateProjectFilename();
    this.storageManager.downloadJSON(data, filename);
  }

  /**
   * インポート
   */
  handleImport() {
    document.getElementById('project-file-input').click();
  }

  /**
   * プロジェクトファイル読込
   */
  async handleProjectFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
      const content = await this.storageManager.readFile(file);
      const data = JSON.parse(content);

      this.applyProjectData(data);
    } catch (error) {
      alert(ERROR_MESSAGES.FILE_PARSE_ERROR);
      console.error(error);
    }

    event.target.value = '';
  }

  /**
   * スクリーンショット
   */
  handleScreenshot() {
    const dataUrl = this.renderer.captureScreenshot();
    const filename = this.storageManager.generateScreenshotFilename();
    this.storageManager.downloadScreenshot(dataUrl, filename);
  }

  /**
   * CSV出力
   */
  handleCSV() {
    const cables = this.cableManager.getAllCables();
    const devices = this.deviceManager.getAllDevices();
    const summary = this.cableManager.getSummary();
    const stats = this.cableManager.getCableStats();

    const csv = this.storageManager.generateFullCSV(cables, devices, summary, stats);
    const filename = this.storageManager.generateProjectFilename().replace('.json', '.csv');
    this.storageManager.downloadCSV(csv, filename);
  }

  /**
   * タブ切替
   */
  switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`tab-${tabName}`).classList.add('active');

    const content = document.getElementById('tab-content');

    if (tabName === 'devices') {
      this.renderDevicesTab(content);
    } else if (tabName === 'cables') {
      this.renderCablesTab(content);
    } else if (tabName === 'summary') {
      this.renderSummaryTab(content);
    }
  }

  /**
   * Render devices tab
   */
  renderDevicesTab(container) {
    const devices = this.deviceManager.getAllDevices();

    if (devices.length === 0) {
      container.innerHTML = '<div class="empty-state">No devices placed</div>';
      return;
    }

    container.innerHTML = devices.map(device => {
      const typeName = device.type === 'custom' && device.customTypeName
        ? device.customTypeName
        : CONSTANTS.DEVICE_TYPE_NAMES[device.type];

      // カスタムデバイスは全体編集、その他は名前のみ編集
      const editButton = device.type === 'custom'
        ? `<button class="btn-edit-device" data-id="${device.id}">✏️ Edit</button>`
        : '';

      // 名前編集ボタン（電源アウトレットとLANパッチ以外）
      const nameEditButton = (device.type !== 'power_outlet' && device.type !== 'lan_patch' && device.name)
        ? `<button class="btn-edit-device-name" data-id="${device.id}" title="Edit name">✏️</button>`
        : '';

      return `
      <div class="device-item ${device.id === this.renderer.selectedDeviceId ? 'selected' : ''}" data-id="${device.id}">
        <div class="device-item-header">
          <div>
            <div class="device-name">
              <span class="color-indicator" style="background-color: ${device.color}"></span>
              ${device.name}
              ${nameEditButton}
            </div>
            <div class="device-type">${typeName}</div>
          </div>
          <div class="item-actions">
            ${editButton}
            <button class="btn-delete-device" data-id="${device.id}">Delete</button>
          </div>
        </div>
      </div>
    `;
    }).join('');

    // イベント追加
    container.querySelectorAll('.device-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (!e.target.classList.contains('btn-delete-device') &&
            !e.target.classList.contains('btn-edit-device') &&
            !e.target.classList.contains('btn-edit-device-name')) {
          this.renderer.selectedDeviceId = item.dataset.id;
          this.renderer.selectedAnnotationId = null;
          this.render();
          this.updateUI();
        }
      });
    });

    container.querySelectorAll('.btn-edit-device-name').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleRenameDevice(btn.dataset.id);
      });
    });

    container.querySelectorAll('.btn-edit-device').forEach(btn => {
      btn.addEventListener('click', () => {
        this.handleEditCustomDevice(btn.dataset.id);
      });
    });

    container.querySelectorAll('.btn-delete-device').forEach(btn => {
      btn.addEventListener('click', () => {
        this.deleteDevice(btn.dataset.id);
      });
    });
  }

  /**
   * Handle device name rename
   */
  handleRenameDevice(deviceId) {
    const device = this.deviceManager.getDeviceById(deviceId);
    if (!device) return;

    const newName = prompt('Enter new device name:', device.name);
    if (!newName || newName === device.name) {
      return;
    }

    if (this.deviceManager.updateDeviceName(deviceId, newName)) {
      this.saveToLocalStorage();
      this.render();
      this.updateUI();
    } else {
      alert('Failed to update device name.');
    }
  }

  /**
   * Render cables tab
   */
  renderCablesTab(container) {
    const cables = this.cableManager.getAllCables();

    if (cables.length === 0) {
      container.innerHTML = '<div class="empty-state">No cables</div>';
      return;
    }

    const roundingMode = this.projectManager.settings.roundingMode;

    container.innerHTML = cables.map(cable => {
      const fromDevice = this.deviceManager.getDeviceById(cable.fromDeviceId);
      const toDevice = this.deviceManager.getDeviceById(cable.toDeviceId);
      const length = roundingMode ? cable.roundedLength : cable.lengthWithMargin;
      const modeText = cable.mode === 'detailed' ? 'Detailed' : 'Simple';

      const offsetText = cable.offset > 0 ? ` (${cable.lengthM.toFixed(1)}m + ${cable.offset.toFixed(1)}m offset)` : '';

      // ケーブルタイプ名を表示
      let typeName = cable.cableType || 'LAN';
      if (cable.cableType === 'Custom' && cable.customTypeName) {
        typeName = cable.customTypeName;
      }

      return `
        <div class="cable-item ${cable.id === this.renderer.selectedCableId ? 'selected' : ''}" data-id="${cable.id}">
          <div class="cable-item-header">
            <div>
              <div class="cable-name">
                <span class="color-indicator" style="background-color: ${cable.color}"></span>
                <span class="cable-name-text" data-id="${cable.id}">${cable.name}</span>
                <button class="btn-edit-cable-name" data-id="${cable.id}" title="Edit name">✏️</button>
              </div>
              <div class="cable-mode">
                ${modeText}: ${fromDevice?.name} → ${toDevice?.name}
                <span class="cable-type-badge" style="background-color: ${cable.color}">${typeName}</span>
                <button class="btn-change-color" data-id="${cable.id}" title="Change cable type">🎨</button>
              </div>
              <div class="cable-length">
                ${length.toFixed(1)}m${offsetText}
                <button class="btn-edit-offset" data-id="${cable.id}" title="Set offset">📏</button>
              </div>
            </div>
            <div class="item-actions">
              <button class="btn-delete-cable" data-id="${cable.id}">Delete</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // イベント追加
    container.querySelectorAll('.cable-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (!e.target.classList.contains('btn-delete-cable') &&
            !e.target.classList.contains('btn-edit-cable-name') &&
            !e.target.classList.contains('btn-edit-offset') &&
            !e.target.classList.contains('btn-change-color')) {
          this.renderer.selectedCableId = item.dataset.id;
          this.renderer.selectedAnnotationId = null;
          this.render();
          this.updateUI();
        }
      });
    });

    container.querySelectorAll('.btn-delete-cable').forEach(btn => {
      btn.addEventListener('click', () => {
        this.deleteCable(btn.dataset.id);
      });
    });

    container.querySelectorAll('.btn-edit-cable-name').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleRenameCable(btn.dataset.id);
      });
    });

    container.querySelectorAll('.btn-edit-offset').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleSetCableOffset(btn.dataset.id);
      });
    });

    container.querySelectorAll('.btn-change-color').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleChangeCableColor(btn.dataset.id);
      });
    });
  }

  /**
   * Handle cable rename
   */
  handleRenameCable(cableId) {
    const cable = this.cableManager.getCableById(cableId);
    if (!cable) return;

    const newName = prompt('Enter new cable name:', cable.name);
    if (!newName || newName === cable.name) {
      return;
    }

    if (this.cableManager.renameCable(cableId, newName)) {
      this.saveToLocalStorage();
      this.render();
      this.updateUI();
    } else {
      alert('Cable name already exists or is invalid.');
    }
  }

  /**
   * Handle cable offset setting
   */
  handleSetCableOffset(cableId) {
    const cable = this.cableManager.getCableById(cableId);
    if (!cable) return;

    const offsetStr = prompt(
      'Enter offset in meters (for height difference, etc.):\n' +
      `Current: ${cable.offset}m`,
      cable.offset
    );

    if (offsetStr === null) {
      return;
    }

    const offset = parseFloat(offsetStr);
    if (isNaN(offset) || offset < 0) {
      alert('Please enter a valid positive number.');
      return;
    }

    if (this.cableManager.setCableOffset(cableId, offset)) {
      this.saveToLocalStorage();
      this.render();
      this.updateUI();
    }
  }

  /**
   * Handle cable color change
   */
  handleChangeCableColor(cableId) {
    const cable = this.cableManager.getCableById(cableId);
    if (!cable) return;

    // ケーブルタイプ選択
    let optionsText = 'Select cable type:\n\n';
    CONSTANTS.CABLE_TYPES.forEach((type, i) => {
      optionsText += `${i + 1}. ${type.description}\n`;
    });
    optionsText += `${CONSTANTS.CABLE_TYPES.length + 1}. Custom (10 colors)\n\nEnter your choice:`;

    const choice = prompt(optionsText);
    if (!choice) return;

    const choiceNum = parseInt(choice);
    let newColor, newCableType, newCustomTypeName = null;

    if (choiceNum >= 1 && choiceNum <= CONSTANTS.CABLE_TYPES.length) {
      // プリセットタイプを選択
      const selectedType = CONSTANTS.CABLE_TYPES[choiceNum - 1];
      newColor = selectedType.color;
      newCableType = selectedType.name;
    } else if (choiceNum === CONSTANTS.CABLE_TYPES.length + 1) {
      // カスタムタイプを選択
      const customTypeName = prompt('Enter custom cable type name (e.g., HDMI, USB):');
      if (!customTypeName) return;

      // カスタムカラー選択
      const colorOptions = CONSTANTS.CUSTOM_CABLE_COLORS.map((c, i) =>
        `${i + 1}. ${c.name} (${c.code})`
      ).join('\n');
      const colorChoice = prompt(`Select color (1-${CONSTANTS.CUSTOM_CABLE_COLORS.length}):\n${colorOptions}`, '1');
      if (colorChoice === null) return;

      const colorIndex = parseInt(colorChoice) - 1;
      newColor = (colorIndex >= 0 && colorIndex < CONSTANTS.CUSTOM_CABLE_COLORS.length)
        ? CONSTANTS.CUSTOM_CABLE_COLORS[colorIndex].code
        : CONSTANTS.CUSTOM_CABLE_COLORS[0].code;

      newCableType = 'Custom';
      newCustomTypeName = customTypeName;
    } else {
      alert('Invalid choice.');
      return;
    }

    if (this.cableManager.setCableType(cableId, newColor, newCableType, newCustomTypeName)) {
      this.saveToLocalStorage();
      this.render();
      this.updateUI();
    }
  }

  /**
   * Render summary tab
   */
  renderSummaryTab(container) {
    const cables = this.cableManager.getAllCables();
    const stats = this.cableManager.getCableStats();
    const roundingMode = this.projectManager.settings.roundingMode;

    // ケーブルタイプ別に集計
    const summaryByType = {};

    cables.forEach(cable => {
      let typeName = cable.cableType || 'LAN';
      if (cable.cableType === 'Custom' && cable.customTypeName) {
        typeName = cable.customTypeName;
      }

      if (!summaryByType[typeName]) {
        summaryByType[typeName] = {
          color: cable.color,
          cables: [],
          totalLength: 0
        };
      }

      const length = roundingMode ? cable.roundedLength : cable.lengthWithMargin;
      summaryByType[typeName].cables.push({ length, cable });
      summaryByType[typeName].totalLength += length;
    });

    let html = '<h3>Cable Summary by Type</h3>';

    // タイプ別に表示
    Object.entries(summaryByType).forEach(([typeName, data]) => {
      html += `<h4 style="color: ${data.color}; margin-top: 20px; margin-bottom: 10px;">${typeName}</h4>`;

      // 長さ別に集計
      const lengthSummary = {};
      data.cables.forEach(({ length }) => {
        const key = String(length.toFixed(1));
        lengthSummary[key] = (lengthSummary[key] || 0) + 1;
      });

      const sorted = Object.entries(lengthSummary).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));

      html += '<table class="summary-table"><thead><tr><th>Length</th><th>Quantity</th></tr></thead><tbody>';
      sorted.forEach(([length, count]) => {
        html += `<tr><td>${length}m</td><td>${count}</td></tr>`;
      });
      html += '</tbody></table>';

      html += `
        <div class="summary-stats" style="background-color: ${data.color}22;">
          <div><strong>Total ${typeName}:</strong> ${data.cables.length} cables</div>
          <div><strong>Total length:</strong> ${data.totalLength.toFixed(1)}m</div>
        </div>
      `;
    });

    // 全体統計
    html += `
      <div class="summary-stats" style="margin-top: 20px; background-color: #e0e0e0;">
        <div><strong>All cables:</strong> ${stats.total}</div>
        <div><strong>Detailed:</strong> ${stats.detailed}</div>
        <div><strong>Simple:</strong> ${stats.simple}</div>
      </div>
    `;

    container.innerHTML = html;
  }

  /**
   * UI更新
   */
  updateUI() {
    // 現在のタブを再描画
    const activeTab = document.querySelector('.tab-btn.active');
    if (activeTab) {
      const tabName = activeTab.id.replace('tab-', '');
      const content = document.getElementById('tab-content');
      if (tabName === 'devices') {
        this.renderDevicesTab(content);
      } else if (tabName === 'cables') {
        this.renderCablesTab(content);
      } else if (tabName === 'summary') {
        this.renderSummaryTab(content);
      }
    }
  }

  /**
   * 設定UIを更新
   */
  updateSettingsUI() {
    const settings = this.projectManager.settings;

    document.getElementById('margin-rate').value = settings.marginRate;
    document.querySelector(`input[name="rounding"][value="${settings.roundingMode ? 'on' : 'off'}"]`).checked = true;

    // 後方互換性: showLabelsからshowDeviceLabels/showCableLabelsへの移行
    const showDeviceLabels = settings.showDeviceLabels !== undefined ? settings.showDeviceLabels :
                             (settings.showLabels !== undefined ? settings.showLabels : true);
    const showCableLabels = settings.showCableLabels !== undefined ? settings.showCableLabels :
                           (settings.showLabels !== undefined ? settings.showLabels : true);

    document.getElementById('show-device-labels').checked = showDeviceLabels;
    document.getElementById('show-cable-labels').checked = showCableLabels;
    document.getElementById('show-grid').checked = settings.showGrid;
    document.getElementById('show-legend').checked = settings.showLegend !== undefined ? settings.showLegend : true;
  }

  /**
   * 描画
   */
  render() {
    this.renderer.render();
  }

  /**
   * ローカルストレージに保存
   */
  saveToLocalStorage() {
    try {
      const data = this.projectManager.exportData();
      this.storageManager.saveToLocal(data);
    } catch (error) {
      console.error('Failed to save to localStorage:', error);
    }
  }

  /**
   * ローカルストレージから読込
   */
  loadFromLocalStorage() {
    try {
      const data = this.storageManager.loadFromLocal();
      if (data) {
        this.projectManager.importData(data);
        this.renderer.backgroundImage = null;

        // 配線ボタンの有効化
        if (this.projectManager.hasScale()) {
          document.getElementById('btn-cable-detail').disabled = false;
          document.getElementById('btn-cable-detail-ortho').disabled = false;
          document.getElementById('btn-cable-simple').disabled = false;
        }

        this.updateSettingsUI();
      }
    } catch (error) {
      console.error('Failed to load from localStorage:', error);
    }
  }
}

// アプリケーション起動
document.addEventListener('DOMContentLoaded', () => {
  window.app = new Application();
});
