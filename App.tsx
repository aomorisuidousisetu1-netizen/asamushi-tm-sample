import React, { useState, useEffect } from 'react';
import { RecordData } from './types';
import EntryForm from './components/EntryForm';
import Manual from './components/Manual';
import { sheetService } from './services/sheetService';
import { ChevronLeft, ChevronRight, History as HistoryIcon, WifiOff, RefreshCw, BookOpen, X, PlusCircle, Pencil, DownloadCloud } from 'lucide-react';
import { getErrorMessage, logError } from './utils/errorHandler';

const App: React.FC = () => {
  // === 状態管理 ===
  // 全レコード
  const [records, setRecords] = useState<RecordData[]>([]);
  
  // 現在表示中のレコードインデックス
  // records.length と同じ値の場合は「新規作成モード」とする
  const [viewIndex, setViewIndex] = useState(0);
  
  // オンライン状態
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  // 未送信（保留中）の同期数
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  
  // 同期処理中フラグ
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  
  // 初期化エラー状態
  const [initError, setInitError] = useState<string | null>(null);

  // マニュアル表示フラグ
  const [showManual, setShowManual] = useState(false);

  // === 初期読み込み ===
  useEffect(() => {
    const initApp = async () => {
      try {
        // 1. まずローカルのデータを表示（即時表示）
        const localRecords = sheetService.getRecords();
        setRecords(localRecords);
        
        // 初期表示を「最新のレコード」にする（データがなければ新規）
        if (localRecords.length > 0) {
          setViewIndex(localRecords.length - 1);
        } else {
          setViewIndex(0);
        }
        
        updatePendingSyncCount();

        // 2. オンラインならクラウドから最新データを取得してマージ
        if (navigator.onLine) {
          setIsLoadingCloud(true);
          const result = await sheetService.syncFromCloud();
          if (result.success) {
            // マージ後のデータを再取得
            const mergedRecords = sheetService.getRecords();
            setRecords(mergedRecords);
            
            // クラウド同期後、最新のレコードを表示する
            // (ユーザーがまだ操作していない、または最新を見ていた場合)
            if (mergedRecords.length > 0) {
                setViewIndex(mergedRecords.length - 1);
            } else {
                setViewIndex(0);
            }
            console.log(`クラウド同期完了: ${result.count}件`);
          }
          setIsLoadingCloud(false);
        }
      } catch (error) {
        logError(error, 'App.useEffect - initApp');
        setInitError('初期データの読み込みに失敗しました。再読み込みしてください。');
        setIsLoadingCloud(false);
      }
    };

    initApp();
  }, []);

  // === オンライン状態の監視 ===
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      // オンライン復帰時に自動同期（送信）を試行
      autoSync();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const updatePendingSyncCount = () => {
    try {
      const pending = sheetService.getPendingSync();
      setPendingSyncCount(pending.length);
    } catch (error) {
      logError(error, 'App.updatePendingSyncCount');
    }
  };

  const autoSync = async () => {
    try {
      if (!sheetService.isOnline()) return;
      const syncCount = await sheetService.syncPendingRecords();
      if (syncCount > 0) {
        updatePendingSyncCount();
      }
    } catch (error) {
      logError(error, 'App.autoSync');
    }
  };

  // 手動同期ボタン（送信 + 受信）
  const handleManualSync = async () => {
    try {
      setIsSyncing(true);

      if (!sheetService.isOnline()) {
        alert('オフラインのため同期できません');
        return;
      }

      // 1. 未送信データの送信
      const sendCount = await sheetService.syncPendingRecords();
      updatePendingSyncCount();

      // 2. 最新データの受信
      const fetchResult = await sheetService.syncFromCloud();
      if (fetchResult.success) {
        const mergedRecords = sheetService.getRecords();
        setRecords(mergedRecords);
        
        // 同期完了後、最新のデータ（最後尾）を表示
        if (mergedRecords.length > 0) {
          setViewIndex(mergedRecords.length - 1);
        } else {
          setViewIndex(0);
        }
      }

      alert(`同期完了\n送信: ${sendCount}件\n受信(全件): ${fetchResult.count}件`);

    } catch (error) {
      logError(error, 'App.handleManualSync');
      alert(getErrorMessage(error));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSave = async (newRecord: RecordData) => {
    try {
      // レコードを保存 (ローカル + Google Sheets)
      const success = await sheetService.saveRecord(newRecord);
      
      // レコードリストを更新
      const updatedRecords = sheetService.getRecords();
      setRecords(updatedRecords);
      
      // 保存後の画面遷移処理:
      // 更新されたレコードが配列のどこにあるかを探す
      const savedRecordIndex = updatedRecords.findIndex(r => r.id === newRecord.id);
      
      if (savedRecordIndex >= 0) {
        // 既存レコードの更新なら、そのページに留まる
        setViewIndex(savedRecordIndex);
      } else {
        // 新規作成（念のためIDで見つからなかった場合）は末尾（最新）を表示
        setViewIndex(updatedRecords.length - 1);
      }
      
      // 未送信件数を更新
      updatePendingSyncCount();
      
      // 結果を通知
      if (success) {
        alert('保存完了しました。');
      } else {
        alert('ローカルに保存しました（後で自動送信されます）。');
      }
    } catch (error) {
      logError(error, 'App.handleSave');
      alert(getErrorMessage(error));
    }
  };

  const nextRecord = () => {
    if (viewIndex < records.length) {
      setViewIndex(viewIndex + 1);
    }
  };

  const prevRecord = () => {
    if (viewIndex > 0) {
      setViewIndex(viewIndex - 1);
    }
  };

  // 現在が新規作成モードかどうか
  const isCreatingNew = viewIndex === records.length;

  if (initError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-red-50 text-red-800">
        <div className="text-center">
          <p className="font-bold mb-2">エラーが発生しました</p>
          <p>{initError}</p>
          <button 
            onClick={() => window.location.reload()}
            className="mt-4 bg-red-600 text-white px-4 py-2 rounded-lg"
          >
            再読み込み
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col max-w-3xl mx-auto shadow-2xl relative font-sans">
      {/* ヘッダー */}
      <header className="bg-blue-900 text-white p-4 shadow-lg sticky top-0 z-50 flex items-center justify-between">
        <div className="flex items-center gap-2">
            <h1 className="text-xl font-black tracking-[0.1em]">浅虫テレメータ</h1>
            {isLoadingCloud && (
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-200 border-t-white"></div>
            )}
        </div>
        
        {/* オンライン状態とボタン群 */}
        <div className="flex items-center gap-2">
          
          {/* 新規作成ボタン (過去ログ閲覧中のみ表示) */}
          {!isCreatingNew && (
            <button
              onClick={() => setViewIndex(records.length)}
              className="flex items-center gap-1 bg-green-500 text-white px-3 py-1.5 rounded-full text-xs font-bold hover:bg-green-600 active:bg-green-700 transition-colors mr-1 shadow-sm"
            >
              <PlusCircle size={16} />
              新規
            </button>
          )}

          {/* 手動同期ボタン (常に表示し、クラウドからの再取得も兼ねる) */}
          <button
            onClick={handleManualSync}
            disabled={isSyncing || !isOnline}
            className={`flex items-center gap-1 text-white px-2 py-1 rounded-full text-xs font-bold transition-colors disabled:opacity-50 ${
                pendingSyncCount > 0 ? 'bg-yellow-500 hover:bg-yellow-600' : 'bg-blue-800 hover:bg-blue-700'
            }`}
          >
            {pendingSyncCount > 0 ? (
                <>
                    <RefreshCw size={14} className={isSyncing ? 'animate-spin' : ''} />
                    {pendingSyncCount}件
                </>
            ) : (
                <DownloadCloud size={16} className={isSyncing ? 'animate-bounce' : ''} />
            )}
          </button>
          
          {/* オフラインインジケーター */}
          {!isOnline && (
            <div className="flex items-center gap-1 bg-red-500 px-2 py-1 rounded-full">
              <WifiOff size={14} />
              <span className="text-xs font-bold">オフライン</span>
            </div>
          )}

          {/* マニュアル切り替えボタン */}
          <button
            onClick={() => setShowManual(!showManual)}
            className="ml-2 p-1.5 bg-blue-800 rounded hover:bg-blue-700 transition-colors"
            aria-label="取扱説明書"
          >
            {showManual ? <X size={20} /> : <BookOpen size={20} />}
          </button>
        </div>
      </header>

      {/* マニュアル表示中はコンテンツを切り替え */}
      {showManual ? (
        <main className="flex-1 bg-slate-50">
          <Manual onClose={() => setShowManual(false)} />
        </main>
      ) : (
        <>
          {/* ナビゲーションバー */}
          <div className="bg-slate-50 border-b border-slate-200 p-4 sticky top-[60px] z-40 shadow-sm">
            <div className="flex items-center justify-between max-w-md mx-auto">
              {/* 前へボタン */}
              <button
                onClick={prevRecord}
                disabled={viewIndex <= 0}
                className="p-3 text-blue-600 disabled:text-slate-200 active:scale-75 transition-transform"
                aria-label="前のレコード"
              >
                <ChevronLeft size={48} strokeWidth={3} />
              </button>
              
              {/* レコード番号表示 */}
              <div className="flex flex-col items-center">
                {isCreatingNew ? (
                  // 新規作成モード時の表示
                  <div className="flex flex-col items-center animate-pulse">
                    <div className="flex items-center gap-2 text-green-600">
                      <Pencil size={24} />
                      <span className="text-2xl font-black tracking-widest">新規入力</span>
                    </div>
                    <p className="text-[10px] text-green-600 font-bold mt-1">NEW RECORD</p>
                  </div>
                ) : (
                  // 過去ログ閲覧時の表示
                  <>
                    <div className="flex items-center gap-2">
                      <HistoryIcon size={18} className="text-blue-400" />
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-black text-blue-900 tabular-nums">
                          {records.length > 0 ? viewIndex + 1 : 0}
                        </span>
                        <span className="text-slate-400 text-lg font-bold">
                          / {records.length}
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mt-1">
                      {viewIndex === records.length - 1 ? "最新のデータ" : "過去ログ編集中"}
                    </p>
                  </>
                )}
              </div>

              {/* 次へボタン */}
              <button
                onClick={nextRecord}
                // 最新のレコードの次は新規作成画面なので、viewIndexがrecords.length未満なら押せる
                disabled={viewIndex >= records.length}
                className={`p-3 active:scale-75 transition-transform ${
                  viewIndex === records.length - 1 
                    ? 'text-green-600 animate-bounce' // 新規作成へ誘導するアニメーション
                    : 'text-blue-600 disabled:text-slate-200'
                }`}
                aria-label="次のレコード"
              >
                <ChevronRight size={48} strokeWidth={3} />
              </button>
            </div>
          </div>

          {/* メインコンテンツ */}
          <main className="flex-1">
            <EntryForm
              onSave={handleSave}
              // records[viewIndex] が undefined の場合は EntryForm 側で新規作成とみなされる
              historicalRecord={records[viewIndex]}
              allRecords={records}
            />
          </main>
        </>
      )}

      {/* モバイル用セーフエリア */}
      <div className="safe-area-bottom h-10 bg-white"></div>
    </div>
  );
};

export default App;