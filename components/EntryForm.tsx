import React, { useState, useEffect, useRef } from 'react';
import { RecordData, OnOffStatus, FacilityStatus } from '../types';
import { Camera, MapPin, Save, Calendar, Loader2, ExternalLink, ImageOff } from 'lucide-react';
import { getErrorMessage, logError } from '../utils/errorHandler';
import { processImage } from '../utils/imageProcessor';

interface EntryFormProps {
  onSave: (record: RecordData) => Promise<void>;
  historicalRecord?: RecordData;
  allRecords: RecordData[];
}

const EntryForm: React.FC<EntryFormProps> = ({ 
  onSave, 
  historicalRecord, 
  allRecords 
}) => {
  // === 状態管理 ===
  // 編集モードかどうか（IDを持っているか）
  const [isEditing, setIsEditing] = useState(false);
  
  // 日付入力への参照
  const dateInputRef = useRef<HTMLInputElement>(null);

  // 画像のロードエラー状態を管理 { index: true }
  const [imageLoadErrors, setImageLoadErrors] = useState<Record<number, boolean>>({});

  // 初期値を定義
  const initialFormState: Partial<RecordData> = {
    inspectionDate: new Date().toISOString().split('T')[0],
    pressureMpa: '',
    waterTemp: '',
    fanStatus: OnOffStatus.OFF,
    tapeHeaterStatus: OnOffStatus.OFF,
    panelHeaterStatus: OnOffStatus.OFF,
    roadHeaterStatus: OnOffStatus.OFF,
    chlorineBefore: '',
    chlorineAfter: '',
    chlorineMeasured: '',
    facilityStatus: FacilityStatus.GOOD,
    power100V: '',
    photos: [],
    gpsLatitude: undefined,
    gpsLongitude: undefined,
    gpsAltitude: undefined,
    photoTakenAt: '',
    remarks: '',
  };

  const [formData, setFormData] = useState<Partial<RecordData>>(initialFormState);
  const [isSaving, setIsSaving] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // === 過去ログ閲覧・新規モード切り替えロジック ===
  useEffect(() => {
    // レコードが切り替わったら画像エラー状態をリセット
    setImageLoadErrors({});

    if (historicalRecord) {
      // 過去ログ表示（編集）モード
      setFormData(historicalRecord);
      setIsEditing(true);
    } else {
      // 新規作成モードへの切り替え時にフォームをリセット
      setIsEditing(false);
      // 日付は常に当日を設定し直す
      setFormData({
        ...initialFormState,
        inspectionDate: new Date().toISOString().split('T')[0]
      });
      setErrorMessage('');
    }
  }, [historicalRecord]);

  const handleInputChange = (
    field: keyof RecordData, 
    value: string | number | OnOffStatus | FacilityStatus | undefined
  ) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setErrorMessage('');
  };

  // カレンダーを開く処理
  const openCalendar = () => {
    if (dateInputRef.current) {
      try {
        // showPicker の存在確認と実行
        if (typeof dateInputRef.current.showPicker === 'function') {
          dateInputRef.current.showPicker();
        } else {
          // フォールバック
          dateInputRef.current.focus();
          dateInputRef.current.click();
        }
      } catch (error) {
        console.warn('showPicker failed, falling back to focus:', error);
        try {
          dateInputRef.current.focus();
          dateInputRef.current.click(); 
        } catch (e) {
          // 無視
        }
      }
    }
  };

  // input自体をクリックした際もshowPickerを試みる
  const handleDateInputClick = (e: React.MouseEvent) => {
    openCalendar();
  };

  const handlePhotoCapture = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const files = event.target.files;
      if (!files || files.length === 0) return;

      setIsProcessingPhoto(true);
      setErrorMessage('');

      const processedResults = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        // 画像圧縮とEXIF解析
        const result = await processImage(file);
        processedResults.push(result);

        // 最初に見つかった有効なEXIF情報をフォームに適用する
        if (result.exif) {
          setFormData(prev => ({
            ...prev,
            gpsLatitude: result.exif?.latitude ?? prev.gpsLatitude,
            gpsLongitude: result.exif?.longitude ?? prev.gpsLongitude,
            gpsAltitude: result.exif?.altitude ?? prev.gpsAltitude,
            photoTakenAt: result.exif?.dateTime ?? prev.photoTakenAt
          }));
        }
      }

      const newPhotos = processedResults.map(r => r.base64);
      
      setFormData(prev => ({
        ...prev,
        photos: [...(prev.photos || []), ...newPhotos],
      }));
      
    } catch (error) {
      logError(error, 'EntryForm.handlePhotoCapture');
      setErrorMessage('写真の処理に失敗しました');
    } finally {
      setIsProcessingPhoto(false);
      // 同じファイルを再度選択できるようにリセット
      event.target.value = '';
    }
  };

  const handleRemovePhoto = (index: number) => {
    setFormData(prev => ({
      ...prev,
      photos: (prev.photos || []).filter((_, i) => i !== index),
    }));
  };

  const handleImageError = (index: number) => {
    setImageLoadErrors(prev => ({ ...prev, [index]: true }));
  };

  // Google Driveの画像URLをプレビュー用のサムネイルURLに変換するヘルパー関数
  const getPreviewUrl = (url: string) => {
    try {
      // Base64の場合はそのまま返す
      if (url.startsWith('data:')) return url;

      // Google DriveのURL形式の場合、thumbnailエンドポイントに変換を試みる
      if (url.includes('drive.google.com') && url.includes('id=')) {
        const match = url.match(/id=([^&]+)/);
        if (match && match[1]) {
          return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w800`;
        }
      }
    } catch (e) {
      console.warn('URL conversion failed', e);
    }
    return url;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setIsSaving(true);
      setErrorMessage('');

      // IDが存在する場合はそれを維持（更新）、なければ新規生成
      const recordId = formData.id || `record_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      // 作成日時が存在する場合は維持（並び順を変えないため）、なければ現在時刻
      const recordCreatedAt = formData.createdAt || Date.now();

      const record: RecordData = {
        id: recordId,
        inspectionDate: formData.inspectionDate || '',
        pressureMpa: formData.pressureMpa || '',
        waterTemp: formData.waterTemp || '',
        fanStatus: formData.fanStatus || OnOffStatus.OFF,
        tapeHeaterStatus: formData.tapeHeaterStatus || OnOffStatus.OFF,
        panelHeaterStatus: formData.panelHeaterStatus || OnOffStatus.OFF,
        roadHeaterStatus: formData.roadHeaterStatus || OnOffStatus.OFF,
        chlorineBefore: formData.chlorineBefore || '',
        chlorineAfter: formData.chlorineAfter || '',
        chlorineMeasured: formData.chlorineMeasured || '',
        facilityStatus: formData.facilityStatus || FacilityStatus.GOOD,
        power100V: formData.power100V || '',
        photos: formData.photos || [],
        gpsLatitude: formData.gpsLatitude,
        gpsLongitude: formData.gpsLongitude,
        gpsAltitude: formData.gpsAltitude,
        photoTakenAt: formData.photoTakenAt,
        remarks: formData.remarks || '',
        createdAt: recordCreatedAt,
      };

      await onSave(record);
      
      if (!isEditing) {
        setFormData({
          ...initialFormState,
          inspectionDate: new Date().toISOString().split('T')[0]
        });
        setImageLoadErrors({});
      }

    } catch (error) {
      logError(error, 'EntryForm.handleSubmit');
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-4 pb-20">
      {/* エラーメッセージ */}
      {errorMessage && (
        <div className="bg-red-50 border border-red-300 text-red-800 px-4 py-3 rounded mb-4">
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 巡回日 */}
        <div>
          <label className="block text-sm font-bold text-slate-700 mb-2">
            巡回日
          </label>
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Calendar className="h-5 w-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
            </div>
            <input
              id="inspection-date-input"
              ref={dateInputRef}
              type="date"
              value={formData.inspectionDate}
              onChange={(e) => handleInputChange('inspectionDate', e.target.value)}
              onClick={handleDateInputClick}
              className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none cursor-pointer shadow-sm text-base"
              required
            />
          </div>
        </div>

        {/* 数値項目セクション */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">
              圧力（MPa）
            </label>
            <input
              type="number"
              step="0.01"
              value={formData.pressureMpa}
              onChange={(e) => handleInputChange('pressureMpa', e.target.value)}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">
              水温（℃）
            </label>
            <input
              type="number"
              step="0.1"
              value={formData.waterTemp}
              onChange={(e) => handleInputChange('waterTemp', e.target.value)}
              className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* 設備状態セクション */}
        <div>
          <h3 className="text-lg font-bold text-slate-800 mb-3">設備状態</h3>
          <div className="space-y-3">
            {[
              { key: 'fanStatus' as const, label: '換気扇' },
              { key: 'tapeHeaterStatus' as const, label: 'テープヒータ' },
              { key: 'panelHeaterStatus' as const, label: 'パネルヒータ' },
              { key: 'roadHeaterStatus' as const, label: 'ロードヒータ' },
            ].map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between bg-slate-50 px-4 py-3 rounded-lg">
                <span className="font-medium text-slate-700">{label}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleInputChange(key, OnOffStatus.ON)}
                    className={`px-6 py-2 rounded-lg font-bold transition-colors ${
                      formData[key] === OnOffStatus.ON
                        ? 'bg-green-600 text-white'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                    }`}
                  >
                    ON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInputChange(key, OnOffStatus.OFF)}
                    className={`px-6 py-2 rounded-lg font-bold transition-colors ${
                      formData[key] === OnOffStatus.OFF
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                    }`}
                  >
                    OFF
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 水質項目セクション */}
        <div>
          <h3 className="text-lg font-bold text-slate-800 mb-3">水質項目</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                計器残塩（校正前）mg/L
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.chlorineBefore}
                onChange={(e) => handleInputChange('chlorineBefore', e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                計器残塩（校正後）mg/L
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.chlorineAfter}
                onChange={(e) => handleInputChange('chlorineAfter', e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                実測残塩 mg/L
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.chlorineMeasured}
                onChange={(e) => handleInputChange('chlorineMeasured', e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* 施設・電力セクション */}
        <div>
          <h3 className="text-lg font-bold text-slate-800 mb-3">施設・電力</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                施設状況
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleInputChange('facilityStatus', FacilityStatus.GOOD)}
                  className={`flex-1 px-6 py-3 rounded-lg font-bold transition-colors ${
                    formData.facilityStatus === FacilityStatus.GOOD
                      ? 'bg-green-600 text-white'
                      : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                  }`}
                >
                  良
                </button>
                <button
                  type="button"
                  onClick={() => handleInputChange('facilityStatus', FacilityStatus.BAD)}
                  className={`flex-1 px-6 py-3 rounded-lg font-bold transition-colors ${
                    formData.facilityStatus === FacilityStatus.BAD
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                  }`}
                >
                  不可
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                100V電力
              </label>
              <input
                type="text"
                value={formData.power100V}
                onChange={(e) => handleInputChange('power100V', e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* 写真・GPSセクション */}
        <div>
          <h3 className="text-lg font-bold text-slate-800 mb-3">写真・位置情報</h3>
          
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-4 space-y-2 text-sm text-slate-600">
             <div className="flex justify-between border-b border-slate-200 pb-1">
                <span>緯度:</span>
                <span className="font-mono font-bold text-slate-800">{formData.gpsLatitude !== undefined ? formData.gpsLatitude.toFixed(6) : '-'}</span>
             </div>
             <div className="flex justify-between border-b border-slate-200 pb-1">
                <span>経度:</span>
                <span className="font-mono font-bold text-slate-800">{formData.gpsLongitude !== undefined ? formData.gpsLongitude.toFixed(6) : '-'}</span>
             </div>
             <div className="flex justify-between border-b border-slate-200 pb-1">
                <span>高度:</span>
                <span className="font-mono font-bold text-slate-800">{formData.gpsAltitude !== undefined ? formData.gpsAltitude.toFixed(1) + 'm' : '-'}</span>
             </div>
             <div className="flex justify-between">
                <span>撮影日時:</span>
                <span className="font-mono font-bold text-slate-800">{formData.photoTakenAt || '-'}</span>
             </div>
             <p className="text-xs text-slate-400 mt-2">※写真のEXIF情報から自動取得されます</p>
          </div>

          {/* 写真追加ボタン */}
          <label className={`w-full flex items-center justify-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-indigo-700 active:bg-indigo-800 transition-colors cursor-pointer ${isProcessingPhoto ? 'opacity-50 cursor-not-allowed' : ''}`}>
            {isProcessingPhoto ? <Loader2 size={20} className="animate-spin" /> : <Camera size={20} />}
            {isProcessingPhoto ? '処理中...' : '写真を追加（EXIF自動読込）'}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={isProcessingPhoto}
              onChange={handlePhotoCapture}
              className="hidden"
            />
          </label>

          {/* 写真プレビュー */}
          {formData.photos && formData.photos.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-2">
              {formData.photos.map((photo, index) => (
                <div key={index} className="relative aspect-square">
                  {!imageLoadErrors[index] ? (
                    <img
                      src={getPreviewUrl(photo)}
                      alt={`Photo ${index + 1}`}
                      className="w-full h-full object-cover rounded-lg bg-slate-100 border border-slate-200"
                      referrerPolicy="no-referrer"
                      onError={() => handleImageError(index)}
                    />
                  ) : (
                    // 画像ロードエラー時のフォールバック表示
                    <div className="w-full h-full bg-slate-100 rounded-lg border border-slate-200 flex flex-col items-center justify-center p-2 text-center">
                        <ImageOff size={24} className="text-slate-400 mb-1" />
                        {/* ここでは元のURL(photo)を使ってリンクさせる（サムネイルではない方） */}
                        {photo.startsWith('http') ? (
                            <a 
                                href={photo} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="flex flex-col items-center text-[10px] text-blue-600 font-bold hover:underline"
                            >
                                <span>画像を開く</span>
                                <ExternalLink size={10} className="mt-0.5" />
                            </a>
                        ) : (
                            <span className="text-[10px] text-red-500 font-bold">読込エラー</span>
                        )}
                    </div>
                  )}
                  
                  {/* 新規写真（Base64）の場合は削除ボタンを表示 */}
                  {/* URLの場合は過去ログなので削除ボタンを出さない運用も考えられるが、ここでは表示しておく */}
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(index)}
                    className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold shadow-md z-10 hover:bg-red-700"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 備考 */}
        <div>
          <label className="block text-sm font-bold text-slate-700 mb-2">
            備考
          </label>
          <textarea
            value={formData.remarks}
            onChange={(e) => handleInputChange('remarks', e.target.value)}
            rows={4}
            className="w-full px-4 py-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        {/* 保存ボタン */}
        <button
          type="submit"
          disabled={isSaving || isProcessingPhoto}
          className={`w-full flex items-center justify-center gap-2 text-white px-6 py-4 rounded-lg font-bold text-lg hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
            isEditing ? 'bg-orange-600' : 'bg-green-600'
          }`}
        >
          <Save size={24} />
          {isSaving ? '保存中...' : (isEditing ? '更新する' : '保存する')}
        </button>
      </form>
    </div>
  );
};

export default EntryForm;