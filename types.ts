// 設備のON/OFF状態
export enum OnOffStatus {
  ON = 'ON',
  OFF = 'OFF'
}

// 施設の状態
export enum FacilityStatus {
  GOOD = '良',
  BAD = '不可'
}

// レコードデータのインターフェース
export interface RecordData {
  id: string;                     // ユニークID
  
  // === 基本情報 ===
  inspectionDate: string;         // 巡回日 (YYYY-MM-DD)
  
  // === 数値項目 ===
  pressureMpa: string;            // 圧力 (MPa)
  waterTemp: string;              // 水温 (℃)
  
  // === 設備状態 (ON/OFF) ===
  fanStatus: OnOffStatus;         // 換気扇
  tapeHeaterStatus: OnOffStatus;  // テープヒータ
  panelHeaterStatus: OnOffStatus; // パネルヒータ
  roadHeaterStatus: OnOffStatus;  // ロードヒータ
  
  // === 水質 ===
  chlorineBefore: string;         // 計器残塩 (校正前) mg/L
  chlorineAfter: string;          // 計器残塩 (校正後) mg/L
  chlorineMeasured: string;       // 実測残塩 mg/L
  
  // === 施設・電力 ===
  facilityStatus: FacilityStatus; // 施設状況
  power100V: string;              // 100V電力
  
  // === 写真・GPS (EXIFから取得) ===
  photos: string[];               // 写真データの配列 (Base64)
  gpsLatitude?: number;           // 緯度 (写真から取得)
  gpsLongitude?: number;          // 経度 (写真から取得)
  gpsAltitude?: number;           // 高度 (写真から取得)
  photoTakenAt?: string;          // 撮影日時 (写真から取得 YYYY-MM-DD HH:mm:ss)

  // === 共通 ===
  remarks: string;                // 備考
  createdAt: number;              // 作成日時 (Unix Timestamp)
}

// サービスレスポンスのインターフェース
export interface ServiceResponse<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}