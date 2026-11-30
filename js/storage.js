import { formatDateTime } from './utils.js';
import { CONSTANTS } from './constants.js';

/**
 * ストレージ管理クラス
 */
export class StorageManager {
  constructor() {
    this.storageKey = CONSTANTS.STORAGE_KEY;
  }

  /**
   * ローカルストレージに保存
   * @param {Object} data - 保存するデータ
   */
  saveToLocal(data) {
    try {
      const json = JSON.stringify(data);
      localStorage.setItem(this.storageKey, json);
    } catch (error) {
      console.error('Failed to save to localStorage:', error);
      throw error;
    }
  }

  /**
   * ローカルストレージから読込
   * @returns {Object|null} 読み込んだデータ
   */
  loadFromLocal() {
    try {
      const json = localStorage.getItem(this.storageKey);
      if (!json) {
        return null;
      }
      return JSON.parse(json);
    } catch (error) {
      console.error('Failed to load from localStorage:', error);
      return null;
    }
  }

  /**
   * ローカルストレージをクリア
   */
  clearLocal() {
    localStorage.removeItem(this.storageKey);
  }

  /**
   * 名前を付けてローカルストレージに保存（同名は上書き）
   * @param {string} name - プロジェクト名
   * @param {Object} data - 保存するデータ
   */
  saveNamed(name, data) {
    const entry = { savedAt: new Date().toISOString(), data };
    localStorage.setItem(CONSTANTS.NAMED_STORAGE_PREFIX + name, JSON.stringify(entry));
  }

  /**
   * 名前付き保存の一覧を取得
   * @returns {Array<{name: string, savedAt: string}>} 保存日時の新しい順
   */
  listNamed() {
    const prefix = CONSTANTS.NAMED_STORAGE_PREFIX;
    const list = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key.startsWith(prefix)) continue;

      try {
        // ponytail: 保存日時を得るため全件をJSON解析する。件数が増えて遅くなったら日時を別キーに持つ
        const entry = JSON.parse(localStorage.getItem(key));
        if (entry && entry.savedAt && entry.data) {
          list.push({ name: key.slice(prefix.length), savedAt: entry.savedAt });
        }
      } catch (error) {
        // 壊れた項目は一覧に出さない
      }
    }

    return list.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  /**
   * 名前付き保存から読込
   * @param {string} name - プロジェクト名
   * @returns {Object|null} 読み込んだデータ
   */
  loadNamed(name) {
    try {
      const json = localStorage.getItem(CONSTANTS.NAMED_STORAGE_PREFIX + name);
      return json ? JSON.parse(json).data || null : null;
    } catch (error) {
      console.error('Failed to load from localStorage:', error);
      return null;
    }
  }

  /**
   * 名前付き保存を削除
   * @param {string} name - プロジェクト名
   */
  deleteNamed(name) {
    localStorage.removeItem(CONSTANTS.NAMED_STORAGE_PREFIX + name);
  }

  /**
   * プロジェクトファイル名を生成
   * @param {Date} date - 日付（省略時は現在時刻）
   * @returns {string} ファイル名
   */
  generateProjectFilename(date = new Date()) {
    const timestamp = formatDateTime(date);
    return `${CONSTANTS.PROJECT_FILE_PREFIX}_${timestamp}.json`;
  }

  /**
   * スクリーンショットファイル名を生成
   * @param {Date} date - 日付（省略時は現在時刻）
   * @returns {string} ファイル名
   */
  generateScreenshotFilename(date = new Date()) {
    const timestamp = formatDateTime(date);
    return `${CONSTANTS.SCREENSHOT_FILE_PREFIX}_${timestamp}.png`;
  }

  /**
   * JSONデータをBlobに変換
   * @param {Object} data - データ
   * @returns {Blob} Blobオブジェクト
   */
  createJsonBlob(data) {
    const json = JSON.stringify(data, null, 2);
    return new Blob([json], { type: 'application/json' });
  }

  /**
   * オブジェクトURLを生成
   * @param {Blob} blob - Blobオブジェクト
   * @returns {string} オブジェクトURL
   */
  createObjectURL(blob) {
    return URL.createObjectURL(blob);
  }

  /**
   * Generate cables list CSV
   * @param {Array} cables - Cable list
   * @param {Array} devices - Device list
   * @returns {string} CSV string
   */
  generateCablesCSV(cables, devices) {
    const lines = [];
    lines.push('Cable List');
    lines.push('Cable Name,Mode,From,To,Actual Length(m),With Margin(m),Rounded(m)');

    const deviceMap = {};
    devices.forEach(device => {
      deviceMap[device.id] = device.name;
    });

    cables.forEach(cable => {
      const mode = cable.mode === 'detailed' ? 'Detailed' : 'Simple';
      const from = deviceMap[cable.fromDeviceId] || cable.fromDeviceId;
      const to = deviceMap[cable.toDeviceId] || cable.toDeviceId;
      const lengthM = cable.lengthM.toFixed(1);
      const lengthWithMargin = cable.lengthWithMargin.toFixed(1);
      const roundedLength = cable.roundedLength ? cable.roundedLength : cable.lengthWithMargin.toFixed(1);

      lines.push(`${cable.name},${mode},${from},${to},${lengthM},${lengthWithMargin},${roundedLength}`);
    });

    return lines.join('\n');
  }

  /**
   * Generate summary CSV
   * @param {Object} summary - Summary data
   * @param {Object} stats - Statistics data
   * @returns {string} CSV string
   */
  generateSummaryCSV(summary, stats) {
    const lines = [];
    lines.push('');
    lines.push('Summary');
    lines.push('Cable Length,Quantity,Detailed,Simple');

    // Sort (ascending)
    const sorted = Object.entries(summary).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));

    sorted.forEach(([length, count]) => {
      lines.push(`${length}m,${count}`);
    });

    lines.push('');
    lines.push(`Total,${stats.detailed + stats.simple},${stats.detailed},${stats.simple}`);

    return lines.join('\n');
  }

  /**
   * 完全なCSVを生成
   * @param {Array} cables - ケーブルリスト
   * @param {Array} devices - 機器リスト
   * @param {Object} summary - 集計データ
   * @param {Object} stats - 統計データ
   * @returns {string} CSV文字列
   */
  generateFullCSV(cables, devices, summary, stats) {
    const cablesCSV = this.generateCablesCSV(cables, devices);
    const summaryCSV = this.generateSummaryCSV(summary, stats);

    return cablesCSV + '\n' + summaryCSV;
  }

  /**
   * CSVファイルをダウンロード
   * @param {string} csv - CSV文字列
   * @param {string} filename - ファイル名
   */
  downloadCSV(csv, filename) {
    // BOM付きUTF-8でエンコード（Excel対応）
    const bom = '\uFEFF';
    const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
    return this.saveBlob(blob, filename);
  }

  /**
   * JSONファイルをダウンロード
   * @param {Object} data - データ
   * @param {string} filename - ファイル名
   */
  downloadJSON(data, filename) {
    return this.saveBlob(this.createJsonBlob(data), filename);
  }

  /**
   * スクリーンショットをダウンロード
   * @param {string} dataUrl - Data URL
   * @param {string} filename - ファイル名
   */
  async downloadScreenshot(dataUrl, filename) {
    const blob = await (await fetch(dataUrl)).blob();
    return this.saveBlob(blob, filename);
  }

  /**
   * Blobを名前を付けて保存
   * 対応ブラウザではOSの保存ダイアログを使い、非対応ブラウザではファイル名を入力させてダウンロードする
   * @param {Blob} blob - Blobオブジェクト
   * @param {string} defaultName - 初期値とするファイル名（拡張子付き）
   */
  async saveBlob(blob, defaultName) {
    const ext = defaultName.slice(defaultName.lastIndexOf('.'));

    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: defaultName,
          types: [{ accept: { [blob.type.split(';')[0]]: [ext] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return;
      } catch (error) {
        if (error.name === 'AbortError') return; // キャンセル
        console.error(error); // 保存ダイアログが使えない場合は下のダウンロードで保存
      }
    }

    const input = prompt('Enter file name:', defaultName);
    if (input === null) return; // キャンセル

    // 空欄の場合は初期値を使用し、拡張子がなければ補う
    const name = input.trim() || defaultName;
    const url = this.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = name.toLowerCase().endsWith(ext) ? name : `${name}${ext}`;
    a.click();

    URL.revokeObjectURL(url);
  }

  /**
   * ファイルを読み込む
   * @param {File} file - ファイルオブジェクト
   * @returns {Promise<string>} ファイル内容
   */
  readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (event) => {
        resolve(event.target.result);
      };

      reader.onerror = (error) => {
        reject(error);
      };

      reader.readAsText(file);
    });
  }

  /**
   * 画像ファイルを読み込む
   * @param {File} file - 画像ファイル
   * @returns {Promise<{dataUrl: string, width: number, height: number}>} 画像データ
   */
  readImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = (event) => {
        const dataUrl = event.target.result;
        const img = new Image();

        img.onload = () => {
          resolve({
            dataUrl,
            width: img.width,
            height: img.height
          });
        };

        img.onerror = () => {
          reject(new Error('Failed to load image'));
        };

        img.src = dataUrl;
      };

      reader.onerror = (error) => {
        reject(error);
      };

      reader.readAsDataURL(file);
    });
  }
}
