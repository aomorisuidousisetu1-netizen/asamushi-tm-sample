import React from 'react';
import { WifiOff, RefreshCw, Camera, Save, ArrowLeft, DownloadCloud, Image, MapPin } from 'lucide-react';

interface ManualProps {
  onClose: () => void;
}

const Manual: React.FC<ManualProps> = ({ onClose }) => {
  return (
    <div className="bg-slate-50 min-h-full pb-20">
      <div className="bg-white p-4 shadow-sm border-b border-slate-200 sticky top-0 z-10 flex items-center gap-3">
        <button 
          onClick={onClose}
          className="p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-full"
        >
          <ArrowLeft size={24} />
        </button>
        <h2 className="text-xl font-bold text-slate-800">取扱説明書</h2>
      </div>

      <div className="p-4 space-y-6 container-max">
        {/* 1. アプリの概要 */}
        <section className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-blue-900 mb-3 border-b border-slate-100 pb-2">1. アプリの概要</h3>
          <p className="text-slate-600 leading-relaxed text-sm">
            浅虫テレメータ巡回アプリは、フィールドでのデータ入力を効率化するためのツールです。
            電波の届かない場所でもデータを入力・保存し、オンライン時にまとめて送信・同期することができます。
          </p>
        </section>

        {/* 2. 基本的な使い方 */}
        <section className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-blue-900 mb-3 border-b border-slate-100 pb-2">2. 基本的な使い方</h3>
          <ol className="space-y-4 text-sm text-slate-700">
            <li className="flex gap-3">
              <span className="bg-blue-100 text-blue-800 font-bold rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0">1</span>
              <span>
                <strong className="block mb-1">データの入力</strong>
                フォームに必要な数値を入力し、設備の状態（ON/OFF）を選択してください。日付欄をタップするとカレンダーから日付を選択できます。
              </span>
            </li>
            <li className="flex gap-3">
              <span className="bg-blue-100 text-blue-800 font-bold rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0">2</span>
              <span>
                <strong className="block mb-1">写真の追加と位置情報</strong>
                <span className="inline-flex items-center gap-1 bg-indigo-600 text-white px-2 py-0.5 rounded text-xs font-bold"><Camera size={12}/> 写真を追加</span> ボタンを押して撮影または選択します。
                <br/>
                <span className="text-xs text-slate-500 mt-1 block">
                  ※写真データに含まれるGPS情報（EXIF）を自動的に読み取り、位置情報として記録します。位置情報を記録するには、カメラアプリの設定で位置情報を有効にして撮影してください。
                </span>
              </span>
            </li>
            <li className="flex gap-3">
              <span className="bg-blue-100 text-blue-800 font-bold rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0">3</span>
              <span>
                <strong className="block mb-1">保存</strong>
                入力が完了したら、画面最下部の <span className="inline-flex items-center gap-1 bg-green-600 text-white px-2 py-0.5 rounded text-xs font-bold"><Save size={12}/> 保存する</span> ボタンを押してください。
              </span>
            </li>
          </ol>
        </section>

        {/* 3. オフライン機能と同期 */}
        <section className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-blue-900 mb-3 border-b border-slate-100 pb-2">3. オフライン機能と同期</h3>
          
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="bg-red-100 p-2 rounded-lg text-red-600">
                <WifiOff size={20} />
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm">オフライン時</h4>
                <p className="text-xs text-slate-600 mt-1">
                  電波がない場所でも保存可能です。データは端末内に一時保存され、画面右上に「オフライン」と表示されます。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="bg-blue-100 p-2 rounded-lg text-blue-800">
                <DownloadCloud size={20} />
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm">手動同期・最新データの取得</h4>
                <p className="text-xs text-slate-600 mt-1">
                  画面右上の雲のマーク <DownloadCloud size={14} className="inline text-blue-800"/> を押すと、クラウド上の最新データを取得し、同時に未送信データを送信します。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="bg-yellow-100 p-2 rounded-lg text-yellow-600">
                <RefreshCw size={20} />
              </div>
              <div>
                <h4 className="font-bold text-slate-800 text-sm">未送信データがある場合</h4>
                <p className="text-xs text-slate-600 mt-1">
                  未送信のデータがある場合、アイコンが黄色くなり件数が表示されます。電波の入る場所でボタンを押して同期を行ってください。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. 過去データの閲覧 */}
        <section className="bg-white rounded-xl p-5 shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-blue-900 mb-3 border-b border-slate-100 pb-2">4. 過去データの閲覧</h3>
          <p className="text-slate-600 leading-relaxed text-sm mb-3">
            画面上部の矢印ボタン <strong>&lt; &gt;</strong> を使って、過去に入力した記録を閲覧・修正できます。
          </p>
          <div className="bg-blue-50 border border-blue-200 rounded p-3 text-xs text-blue-800">
             <strong>ヒント：</strong> 
             右矢印を最後まで送ると「新規作成」モードになります。過去ログ閲覧中にヘッダーの「＋新規」ボタンを押すことでも、即座に最新の新規入力画面へ移動できます。
          </div>
        </section>
      </div>
    </div>
  );
};

export default Manual;