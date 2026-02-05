# 浅虫テレメータ巡回アプリ

オフライン環境での利用を想定した、フィールドデータ入力アプリケーションです。
入力されたデータは端末内に一時保存され、オンライン復帰時にGoogle Sheetsへ同期することができます。

## ✨ 主な機能

*   **データ入力**: 数値、日付、設備のON/OFF状態、水質データなどの記録
*   **オフライン対応**: 電波がない場所でも入力・保存が可能（LocalStorage使用）
*   **自動同期**: オンライン復帰時に未送信データを自動検知して送信
*   **写真機能**: 画像添付時にEXIF（GPS・撮影日時）を自動取得、圧縮して送信、Google Driveへ保存
*   **過去ログ閲覧**: 端末に保存された過去の記録を参照

## 🚀 セットアップ手順

このアプリを完全に動作させるためには、Google Sheets（スプレッドシート）と連携させるための設定が必要です。

### 1. Google Sheets & Apps Script (GAS) の準備

データの送信先となるバックエンドを作成します。

1.  新規の **Googleスプレッドシート** を作成します。
2.  スプレッドシートのメニュー `拡張機能` > `Apps Script` を開きます。
3.  エディタが開いたら、以下のコードをコピーして貼り付けます（既存のコードはすべて削除して上書きしてください）。
    
    > **⚠️重要:** もし既存のコードの先頭に `/** @OnlyCurrentDoc */` というコメントがある場合は、**必ず削除**してください。この行があると権限エラーが発生します。

    ```javascript
    // ==========================================
    // 設定項目
    // ==========================================
    var SHEET_NAME = "シート1";
    // 画像を保存するGoogle DriveフォルダのID
    // URLが https://drive.google.com/drive/folders/1iAjnpInAjyO0cuhis_dLvDBEYK3O0GaV?usp=drive_link の場合、末尾のIDを指定
    var FOLDER_ID = "1iAjnpInAjyO0cuhis_dLvDBEYK3O0GaV"; 
    // ==========================================

    function doPost(e) {
      return handleRequest(e);
    }

    function doGet(e) {
      return handleRequest(e);
    }

    function handleRequest(e) {
      var lock = LockService.getScriptLock();
      lock.tryLock(30000); // 画像処理のためロック時間を長めに

      try {
        var ss = SpreadsheetApp.getActiveSpreadsheet();
        var sheet = ss.getSheetByName(SHEET_NAME) || ss.getActiveSheet();

        // GETリクエスト: データを返却
        if (e.parameter && !e.postData) {
          var rows = sheet.getDataRange().getValues();
          var data = [];
          
          // ヘッダー行(0行目)をスキップして1行目から取得
          // カラム順序: 
          // 0:ID, 1:巡回日, 2:作成日時, 3:圧力, 4:水温, 
          // 5:換気扇, 6:テープ, 7:パネル, 8:ロード, 
          // 9:計器前, 10:計器後, 11:実測, 12:施設, 13:電力, 14:備考, 
          // 15:写真数, 16:緯度, 17:経度, 18:高度, 19:撮影日時, 20:写真URL(カンマ区切り)
          for (var i = 1; i < rows.length; i++) {
            var row = rows[i];
            if (row[0] === "") continue; 

            data.push({
              id: row[0],
              inspectionDate: formatDate(row[1]),
              createdAt: row[2],
              pressureMpa: row[3],
              waterTemp: row[4],
              fanStatus: row[5],
              tapeHeaterStatus: row[6],
              panelHeaterStatus: row[7],
              roadHeaterStatus: row[8],
              chlorineBefore: row[9],
              chlorineAfter: row[10],
              chlorineMeasured: row[11],
              facilityStatus: row[12],
              power100V: row[13],
              remarks: row[14],
              // 写真URLを配列として返す（空の場合は空配列）
              photos: row[20] ? row[20].split(",") : [],
              gpsLatitude: row[16],
              gpsLongitude: row[17],
              gpsAltitude: row[18],
              photoTakenAt: row[19]
            });
          }
          
          return ContentService.createTextOutput(JSON.stringify(data))
            .setMimeType(ContentService.MimeType.JSON);
        }

        // POSTリクエスト: データを保存
        if (e.postData) {
          var data = JSON.parse(e.postData.contents);
          
          // ヘッダー行がない場合は作成（初回のみ）
          if (sheet.getLastRow() === 0) {
            var headers = [
              "ID", "巡回日", "作成日時", "圧力(MPa)", "水温(℃)",
              "換気扇", "テープヒータ", "パネルヒータ", "ロードヒータ",
              "計器残塩(前)", "計器残塩(後)", "実測残塩",
              "施設状況", "100V電力", "備考", 
              "写真数", "緯度", "経度", "高度", "撮影日時", "写真フォルダURL"
            ];
            sheet.appendRow(headers);
          }

          // 画像処理
          var photoUrls = [];
          if (data.photos && data.photos.length > 0) {
            // FOLDER_IDのチェック
            if (!FOLDER_ID) {
               photoUrls.push("Error: FOLDER_ID not configured in GAS script.");
            } else {
               try {
                  var folder = DriveApp.getFolderById(FOLDER_ID);
                  var dateStr = data.inspectionDate.replace(/-/g, "");
                  
                  // 巡回日ごとのサブフォルダを作成
                  var subFolders = folder.getFoldersByName(dateStr);
                  var subFolder;
                  if (subFolders.hasNext()) {
                    subFolder = subFolders.next();
                  } else {
                    subFolder = folder.createFolder(dateStr);
                  }

                  for (var i = 0; i < data.photos.length; i++) {
                    // Base64ヘッダー除去 (data:image/jpeg;base64, の部分)
                    var parts = data.photos[i].split(',');
                    var base64Data = parts.length > 1 ? parts[1] : parts[0];
                    
                    if (!base64Data) continue;
                    
                    var decoded = Utilities.base64Decode(base64Data);
                    var blob = Utilities.newBlob(decoded, "image/jpeg", data.id + "_" + (i+1) + ".jpg");
                    var file = subFolder.createFile(blob);
                    
                    // ★重要: 画像ファイルの権限を「リンクを知っている全員が閲覧可」に変更
                    // これを行わないと、アプリ側で画像が表示されません
                    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
                    
                    // アプリ側で表示できるように直リンク形式（export=view）に変換
                    photoUrls.push("https://drive.google.com/uc?export=view&id=" + file.getId());
                  }
               } catch (err) {
                  // エラーが発生した場合、スプレッドシートのセルに書き込む
                  photoUrls.push("Error: " + err.toString());
                  console.error("画像保存エラー: " + err);
               }
            }
          }

          // データの行を追加
          var rowData = [
            data.id,
            data.inspectionDate,
            new Date(data.createdAt).toLocaleString('ja-JP'),
            data.pressureMpa,
            data.waterTemp,
            data.fanStatus,
            data.tapeHeaterStatus,
            data.panelHeaterStatus,
            data.roadHeaterStatus,
            data.chlorineBefore,
            data.chlorineAfter,
            data.chlorineMeasured,
            data.facilityStatus,
            data.power100V,
            data.remarks,
            data.photos ? data.photos.length : 0,
            data.gpsLatitude || "",
            data.gpsLongitude || "",
            data.gpsAltitude || "",
            data.photoTakenAt || "",
            photoUrls.join(",")
          ];
          
          sheet.appendRow(rowData);
          
          return ContentService.createTextOutput(JSON.stringify({ 'result': 'success' }))
            .setMimeType(ContentService.MimeType.JSON);
        }
        
      } catch (error) {
        return ContentService.createTextOutput(JSON.stringify({ 'result': 'error', 'error': error.toString() }))
          .setMimeType(ContentService.MimeType.JSON);
      } finally {
        lock.releaseLock();
      }
    }

    function formatDate(date) {
      if (!date) return "";
      if (date instanceof Date) {
        var year = date.getFullYear();
        var month = ('0' + (date.getMonth() + 1)).slice(-2);
        var day = ('0' + date.getDate()).slice(-2);
        return year + '-' + month + '-' + day;
      }
      return date;
    }

    // ★重要: この関数は権限承認のためだけに存在します。
    // エディタでこの関数を選択して「実行」ボタンを押し、権限を承認してください。
    function testDriveAccess() {
      if (!FOLDER_ID) {
        console.log("フォルダIDが設定されていません");
        return;
      }
      try {
        var folder = DriveApp.getFolderById(FOLDER_ID);
        console.log("フォルダアクセス成功: " + folder.getName());
      } catch (e) {
        console.log("エラー: " + e.toString());
      }
    }
    ```

4.  **【権限エラー解消手順】**
    *   GASエディタの上部にあるプルダウンメニュー（通常は `doPost` になっています）をクリックし、**`testDriveAccess`** を選択してください。
    *   その横にある「**実行**」ボタンを押します。
    *   「承認が必要です」というダイアログが出たら、「権限を確認」→ Googleアカウント選択 → 「詳細」→ 「...（安全ではないページ）に移動」→ 「許可」と進んでください。
    *   実行ログに「フォルダアクセス成功」と表示されればOKです。
    
    ### ⚠️ エラー「You do not have permission...」が消えない場合
    
    上記の「実行」ボタンを押しても認証ダイアログが出ず、赤いエラーログが表示され続ける場合は、以下の手順で権限設定ファイル（マニフェスト）を直接編集してください。

    1. GASエディタ左側の歯車アイコン（**プロジェクトの設定**）をクリックします。
    2. 「**「appsscript.json」マニフェスト ファイルをエディタで表示する**」にチェックを入れます。
    3. エディタ画面に戻り、左側のファイル一覧に表示された `appsscript.json` をクリックします。
    4. 内容を以下のコードにすべて書き換えて、保存してください。

    ```json
    {
      "timeZone": "Asia/Tokyo",
      "dependencies": {
      },
      "webapp": {
        "access": "ANYONE",
        "executeAs": "USER_DEPLOYING"
      },
      "exceptionLogging": "STACKDRIVER",
      "oauthScopes": [
        "https://www.googleapis.com/auth/spreadsheets",
        "https://www.googleapis.com/auth/drive",
        "https://www.googleapis.com/auth/script.external_request"
      ]
    }
    ```
    5. 再度 `testDriveAccess` を実行してください。今度は認証ダイアログが表示されるはずです。

5.  **デプロイ** ボタン（画面右上）をクリックし、「**新しいデプロイ**」を選択します。
6.  設定画面で以下のように選択します：
    *   **種類の選択**: ウェブアプリ
    *   **説明**: (任意、例: update for image sharing)
    *   **次のユーザーとして実行**: 自分
    *   **アクセスできるユーザー**: **全員**
7.  「デプロイ」ボタンを押します。
8.  **新しいウェブアプリのURL** をコピーし、アプリ側の `services/googleSheetsService.ts` に設定してください。
