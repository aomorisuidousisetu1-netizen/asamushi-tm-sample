import { RecordData, ServiceResponse } from '../types';
import { AppError, ErrorCode, logError } from '../utils/errorHandler';
import { localStorageService } from './localStorageService';

// =================================================================================
// 【重要】設定が必要な箇所
// Google Apps Script (GAS) のウェブアプリURLをここに設定してください。
// GAS側で doGet と doPost の両方が実装されている必要があります。
//
// ⚠️ デプロイ時の注意点:
// 1. 画面右上の「デプロイ」ボタン -> 「新しいデプロイ」を選択
// 2. 種類の選択: 「ウェブアプリ」
// 3. アクセスできるユーザー: 「全員 (Anyone)」 ※これ以外だとエラーになります
// 4. デプロイ後に表示される URL (末尾が /exec) をコピーして以下に貼り付け
// =================================================================================
const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyN3z6Z9q1fwA26ikja5g5icI5ZplWsaPc1MlQSWRyxYYVgjyseRjp52mBAIjYXDSZV3Q/exec';

const REQUEST_TIMEOUT = 30000; // 画像送信を考慮して長めに設定

class GoogleSheetsService {
  // Google Sheetsへデータを送信
  async sendToSheets(record: RecordData): Promise<ServiceResponse> {
    if (!GOOGLE_SCRIPT_URL) {
      console.warn('Google Script URL is not configured.');
      return { success: false, error: 'URL未設定' };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

      // POSTリクエスト
      // 画像データも含むためペイロードサイズに注意
      const response = await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify(record),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new AppError(`HTTP Error: ${response.status}`, ErrorCode.NETWORK_ERROR);
      }

      // レスポンスがJSONかどうかのチェック
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        throw new AppError('GASからHTMLエラーが返されました。GASスクリプトを実行して承認してください。', ErrorCode.NETWORK_ERROR);
      }

      const result = await response.json();
      return { success: true, data: result };

    } catch (error) {
      return this.handleFetchError(error, 'sendToSheets');
    }
  }

  // Google Sheetsから全データを取得
  async fetchRecords(): Promise<ServiceResponse<RecordData[]>> {
    if (!GOOGLE_SCRIPT_URL) {
      return { success: false, error: 'URL未設定' };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

      // キャッシュ回避と明示的なGETパラメータ
      let fetchUrl = GOOGLE_SCRIPT_URL;
      try {
        const urlObj = new URL(GOOGLE_SCRIPT_URL);
        urlObj.searchParams.append('t', String(Date.now()));
        // action=readはGAS側では必須ではないが、明示のために付与
        urlObj.searchParams.append('action', 'read');
        fetchUrl = urlObj.toString();
      } catch (e) {
        console.warn('URL parsing failed, using raw URL');
      }

      // GETリクエスト
      const response = await fetch(fetchUrl, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        redirect: 'follow', // リダイレクトを自動追跡
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new AppError(`HTTP Error: ${response.status} ${response.statusText}`, ErrorCode.NETWORK_ERROR);
      }

      // レスポンスがJSONかどうかのチェック
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("text/html")) {
        console.error('Received HTML instead of JSON:', await response.text());
        throw new AppError('GASからHTMLが返されました。GAS側で「doGet」を手動実行して権限を承認し、新しいデプロイを作成してください。', ErrorCode.NETWORK_ERROR);
      }

      const rawData = await response.json();
      
      if (!Array.isArray(rawData)) {
        throw new AppError('Invalid data format received', ErrorCode.NETWORK_ERROR);
      }

      // レスポンスデータのマッピング
      // GASからのphotosはURLの配列として返ってくる想定
      const records: RecordData[] = rawData.map((item: any) => ({
        id: item.id,
        inspectionDate: item.inspectionDate,
        pressureMpa: String(item.pressureMpa),
        waterTemp: String(item.waterTemp),
        fanStatus: item.fanStatus,
        tapeHeaterStatus: item.tapeHeaterStatus,
        panelHeaterStatus: item.panelHeaterStatus,
        roadHeaterStatus: item.roadHeaterStatus,
        chlorineBefore: String(item.chlorineBefore),
        chlorineAfter: String(item.chlorineAfter),
        chlorineMeasured: String(item.chlorineMeasured),
        facilityStatus: item.facilityStatus,
        power100V: String(item.power100V),
        remarks: item.remarks,
        // 写真URL配列をセット
        photos: Array.isArray(item.photos) ? item.photos : [],
        
        // 新しいEXIF関連フィールド
        gpsLatitude: item.gpsLatitude ? Number(item.gpsLatitude) : undefined,
        gpsLongitude: item.gpsLongitude ? Number(item.gpsLongitude) : undefined,
        gpsAltitude: item.gpsAltitude ? Number(item.gpsAltitude) : undefined,
        photoTakenAt: item.photoTakenAt || '',
        
        createdAt: new Date(item.createdAt).getTime() || 0
      }));

      records.sort((a, b) => a.createdAt - b.createdAt);

      return {
        success: true,
        data: records
      };

    } catch (error) {
      return this.handleFetchError<RecordData[]>(error, 'fetchRecords');
    }
  }

  // 同期待ちのレコードを一括送信
  async syncPendingRecords(): Promise<ServiceResponse[]> {
    const pending = localStorageService.getPendingSync();
    if (pending.length === 0) return [];

    const results: ServiceResponse[] = [];
    for (const record of pending) {
      const result = await this.sendToSheets(record);
      results.push(result);
      if (result.success) {
        localStorageService.removePendingSync(record.id);
      }
    }
    return results;
  }

  isOnline(): boolean {
    return navigator.onLine;
  }

  private handleFetchError<T = void>(error: unknown, context: string): ServiceResponse<T> {
    if (error instanceof DOMException && error.name === 'AbortError') {
      logError(new Error('Request timeout'), `GoogleSheetsService.${context}`);
      return { success: false, error: '通信がタイムアウトしました' };
    }
    
    logError(error, `GoogleSheetsService.${context}`);
    
    let errorMessage = '通信エラーが発生しました';
    if (error instanceof AppError) {
        errorMessage = error.message;
    } else if (error instanceof TypeError && error.message.includes('Failed to fetch')) {
        // CORSエラーやネットワークエラー
        errorMessage = 'サーバーに接続できませんでした（CORSエラー）。\n\n【トラブルシューティング】\n1. デプロイ設定を確認してください。\n   「アクセスできるユーザー」が **「全員 (Anyone)」** になっている必要があります。\n   ※「自分のみ」や「Googleアカウントを持つ全員」では動きません。\n\n2. 設定を変更した場合は、必ず**「新しいデプロイ」**を作成し、新しいURLを発行してアプリに設定してください。';
    }

    return { 
      success: false, 
      error: errorMessage
    };
  }
}

export const googleSheetsService = new GoogleSheetsService();