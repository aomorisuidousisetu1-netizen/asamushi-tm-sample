// グローバルなEXIFオブジェクトの型定義
declare const EXIF: any;

export interface ProcessedImage {
  base64: string;
  exif?: {
    latitude?: number;
    longitude?: number;
    altitude?: number;
    dateTime?: string;
  };
}

// 画像を圧縮し、EXIF情報を抽出するメイン関数
export const processImage = async (file: File): Promise<ProcessedImage> => {
  const exifData = await getExifData(file);
  const compressedBase64 = await compressImage(file);
  
  return {
    base64: compressedBase64,
    exif: exifData
  };
};

// EXIF情報の取得
const getExifData = (file: File): Promise<ProcessedImage['exif'] | undefined> => {
  return new Promise((resolve) => {
    try {
      if (typeof EXIF === 'undefined') {
        console.warn('Exif.js not loaded');
        resolve(undefined);
        return;
      }

      // EXIF.getData はグローバルオブジェクトを使用
      EXIF.getData(file, function(this: any) {
        // fileオブジェクト自体にexifdataがセットされるが、
        // thisもそのオブジェクトを指す設計になっている
        const allTags = EXIF.getAllTags(this);
        
        if (!allTags) {
          resolve(undefined);
          return;
        }

        const result: ProcessedImage['exif'] = {};

        // 緯度経度の変換
        if (allTags.GPSLatitude && allTags.GPSLongitude) {
          const latRef = allTags.GPSLatitudeRef || 'N';
          const lonRef = allTags.GPSLongitudeRef || 'E';
          result.latitude = convertDMSToDD(allTags.GPSLatitude, latRef);
          result.longitude = convertDMSToDD(allTags.GPSLongitude, lonRef);
        }

        // 高度
        if (allTags.GPSAltitude) {
          const alt = parseFloat(allTags.GPSAltitude);
          // GPSAltitudeRef: 0 = 海抜以上, 1 = 海抜以下
          const altRef = allTags.GPSAltitudeRef; 
          result.altitude = altRef === 1 ? -alt : alt;
        }

        // 撮影日時 (Format: "YYYY:MM:DD HH:MM:SS")
        if (allTags.DateTimeOriginal) {
          // 表示しやすい形式に変換 ("YYYY-MM-DD HH:mm:ss")
          result.dateTime = allTags.DateTimeOriginal.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
        }

        resolve(result);
      });
    } catch (e) {
      console.error('EXIF extraction failed', e);
      resolve(undefined);
    }
  });
};

// [度, 分, 秒] を 10進数に変換
const convertDMSToDD = (dms: number[], ref: string): number => {
  if (!dms || dms.length < 3) return 0;
  let dd = dms[0] + dms[1] / 60 + dms[2] / 3600;
  if (ref === "S" || ref === "W") {
    dd = dd * -1;
  }
  return dd;
};

// 画像の圧縮 (Canvas使用)
// L版印刷 (127mm x 89mm) で 300dpi を確保するためには、長辺が約1500px必要
const compressImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context not available'));
          return;
        }

        // リサイズ計算
        // 300dpi L版相当 (約1500px) + α で 1600px に設定
        const MAX_WIDTH = 1600;
        const MAX_HEIGHT = 1600;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        // 小数点を防ぐ
        width = Math.floor(width);
        height = Math.floor(height);

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        // JPEG圧縮 (品質 0.8 = 80%)
        // 印刷用途のため高めに設定
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve(compressedDataUrl);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};