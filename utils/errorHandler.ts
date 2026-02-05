// カスタムエラークラス
export class AppError extends Error {
  constructor(
    message: string,
    public code: string,
    public severity: 'low' | 'medium' | 'high' = 'medium'
  ) {
    super(message);
    this.name = 'AppError';
  }
}

// エラータイプ
export enum ErrorCode {
  NETWORK_ERROR = 'NETWORK_ERROR',
  STORAGE_ERROR = 'STORAGE_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  GPS_ERROR = 'GPS_ERROR',
  CAMERA_ERROR = 'CAMERA_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
}

// エラーメッセージのマッピング (日本語)
const ERROR_MESSAGES: Record<string, string> = {
  [ErrorCode.NETWORK_ERROR]: 'ネットワークエラーが発生しました。',
  [ErrorCode.STORAGE_ERROR]: 'データの保存に失敗しました。',
  [ErrorCode.VALIDATION_ERROR]: '入力内容に誤りがあります。',
  [ErrorCode.GPS_ERROR]: '位置情報の取得に失敗しました。',
  [ErrorCode.CAMERA_ERROR]: 'カメラの起動に失敗しました。',
  [ErrorCode.UNKNOWN_ERROR]: '予期しないエラーが発生しました。',
};

/**
 * エラーを解析し、ユーザー向けのメッセージを返します
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.message;
  }
  
  if (error instanceof Error) {
    return error.message || ERROR_MESSAGES[ErrorCode.UNKNOWN_ERROR];
  }
  
  return ERROR_MESSAGES[ErrorCode.UNKNOWN_ERROR];
}

/**
 * エラーをコンソールに出力します (開発用)
 */
export function logError(error: unknown, context?: string): void {
  const timestamp = new Date().toISOString();
  const contextStr = context ? `[${context}] ` : '';
  
  console.error(`${timestamp} ${contextStr}Error:`, error);
  
  if (error instanceof Error && error.stack) {
    console.error('Stack trace:', error.stack);
  }
}

/**
 * エラーハンドリング付きの非同期関数ラッパー
 */
export async function withErrorHandling<T>(
  fn: () => Promise<T>,
  errorCallback?: (error: unknown) => void
): Promise<T | null> {
  try {
    return await fn();
  } catch (error) {
    logError(error);
    if (errorCallback) {
      errorCallback(error);
    }
    return null;
  }
}