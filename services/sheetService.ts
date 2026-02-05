import { RecordData } from '../types';
import { localStorageService } from './localStorageService';
import { googleSheetsService } from './googleSheetsService';
import { logError } from '../utils/errorHandler';

class SheetService {
  // 全レコードを取得（ローカル）
  getRecords(): RecordData[] {
    return localStorageService.getRecords();
  }

  // レコードを保存（ローカル + 可能ならクラウド）
  async saveRecord(record: RecordData): Promise<boolean> {
    try {
      localStorageService.saveRecord(record);

      if (googleSheetsService.isOnline()) {
        const result = await googleSheetsService.sendToSheets(record);
        if (result.success) {
          return true;
        } else {
          localStorageService.addPendingSync(record);
          return false;
        }
      } else {
        localStorageService.addPendingSync(record);
        return false;
      }
    } catch (error) {
      logError(error, 'SheetService.saveRecord');
      try { localStorageService.addPendingSync(record); } catch (e) {}
      return false;
    }
  }

  // クラウドから最新データを取得し、ローカルの未送信データとマージする
  async syncFromCloud(): Promise<{ success: boolean; count: number }> {
    if (!googleSheetsService.isOnline()) {
      return { success: false, count: 0 };
    }

    try {
      // 1. スプレッドシートから全件取得
      const response = await googleSheetsService.fetchRecords();
      
      if (!response.success || !response.data) {
        throw new Error(response.error || 'Failed to fetch records');
      }

      const cloudRecords = response.data;

      // 2. ローカルにある「未送信(Pending)」のデータを取得
      //    (これらはまだクラウドにないので、消してはいけない)
      const pendingRecords = localStorageService.getPendingSync();

      // 3. マージ処理
      //    クラウドのデータをベースに、未送信データを追加する
      //    Mapを使って重複排除（IDをキーにする）
      const mergedMap = new Map<string, RecordData>();
      
      cloudRecords.forEach(r => mergedMap.set(r.id, r));
      pendingRecords.forEach(r => mergedMap.set(r.id, r)); // Pendingで上書き（最新の未送信状態を優先）

      // 配列に戻してソート
      const mergedRecords = Array.from(mergedMap.values()).sort(
        (a, b) => a.createdAt - b.createdAt
      );

      // 4. ローカルストレージを全更新
      localStorageService.saveAllRecords(mergedRecords);

      return { success: true, count: mergedRecords.length };

    } catch (error) {
      logError(error, 'SheetService.syncFromCloud');
      return { success: false, count: 0 };
    }
  }

  // レコードを削除
  deleteRecord(id: string): void {
    localStorageService.deleteRecord(id);
  }

  getPendingSync(): RecordData[] {
    return localStorageService.getPendingSync();
  }

  async syncPendingRecords(): Promise<number> {
    try {
      const results = await googleSheetsService.syncPendingRecords();
      const successCount = results.filter(r => r.success).length;
      return successCount;
    } catch (error) {
      logError(error, 'SheetService.syncPendingRecords');
      return 0;
    }
  }

  isOnline(): boolean {
    return googleSheetsService.isOnline();
  }
}

export const sheetService = new SheetService();