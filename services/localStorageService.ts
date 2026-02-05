import { RecordData } from '../types';
import { AppError, ErrorCode, logError } from '../utils/errorHandler';

const STORAGE_KEY = 'asamushi_records';
const PENDING_SYNC_KEY = 'asamushi_pending_sync';

class LocalStorageService {
  // 保存されているレコードを取得
  getRecords(): RecordData[] {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return [];
      
      const parsed = JSON.parse(data);
      // 日付順（古い順）にソート
      return Array.isArray(parsed) 
        ? parsed.sort((a: RecordData, b: RecordData) => a.createdAt - b.createdAt)
        : [];
    } catch (error) {
      logError(error, 'LocalStorageService.getRecords');
      throw new AppError(
        'データの読み込みに失敗しました',
        ErrorCode.STORAGE_ERROR
      );
    }
  }

  // レコードを保存（新規作成または更新）
  saveRecord(record: RecordData): void {
    try {
      const records = this.getRecords();
      
      const existingIndex = records.findIndex(r => r.id === record.id);
      if (existingIndex >= 0) {
        records[existingIndex] = record;
      } else {
        records.push(record);
      }
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      logError(error, 'LocalStorageService.saveRecord');
      throw new AppError(
        'データの保存に失敗しました',
        ErrorCode.STORAGE_ERROR
      );
    }
  }

  // 全レコードを一括保存（クラウド同期用）
  saveAllRecords(records: RecordData[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (error) {
      logError(error, 'LocalStorageService.saveAllRecords');
      throw new AppError(
        'データの一括保存に失敗しました',
        ErrorCode.STORAGE_ERROR
      );
    }
  }

  // レコードを削除
  deleteRecord(id: string): void {
    try {
      const records = this.getRecords();
      const filtered = records.filter(r => r.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    } catch (error) {
      logError(error, 'LocalStorageService.deleteRecord');
      throw new AppError(
        'データの削除に失敗しました',
        ErrorCode.STORAGE_ERROR
      );
    }
  }

  // 同期待ちキューにレコードを追加
  addPendingSync(record: RecordData): void {
    try {
      const pending = this.getPendingSync();
      pending.push(record);
      localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(pending));
    } catch (error) {
      logError(error, 'LocalStorageService.addPendingSync');
      throw new AppError(
        '同期待ちキューへの追加に失敗しました',
        ErrorCode.STORAGE_ERROR
      );
    }
  }

  // 同期待ちのレコードを取得
  getPendingSync(): RecordData[] {
    try {
      const data = localStorage.getItem(PENDING_SYNC_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      logError(error, 'LocalStorageService.getPendingSync');
      return [];
    }
  }

  // 同期待ちキューをクリア
  clearPendingSync(): void {
    try {
      localStorage.removeItem(PENDING_SYNC_KEY);
    } catch (error) {
      logError(error, 'LocalStorageService.clearPendingSync');
    }
  }

  // 特定のIDのレコードを同期待ちキューから削除
  removePendingSync(id: string): void {
    try {
      const pending = this.getPendingSync();
      const filtered = pending.filter(r => r.id !== id);
      localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(filtered));
    } catch (error) {
      logError(error, 'LocalStorageService.removePendingSync');
    }
  }
}

export const localStorageService = new LocalStorageService();