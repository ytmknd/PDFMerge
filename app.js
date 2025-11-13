// グローバル変数
let pdfFiles = [];

// DOM要素の取得
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const selectBtn = document.getElementById('selectBtn');
const fileList = document.getElementById('fileList');
const fileListContainer = document.getElementById('fileListContainer');
const mergeBtn = document.getElementById('mergeBtn');
const clearBtn = document.getElementById('clearBtn');
const progressContainer = document.getElementById('progressContainer');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');

// イベントリスナーの設定
dropZone.addEventListener('click', () => fileInput.click());
selectBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
});

fileInput.addEventListener('change', (e) => {
    handleFiles(e.target.files);
});

// ドラッグ&ドロップイベント
dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    handleFiles(e.dataTransfer.files);
});

// ファイル処理
function handleFiles(files) {
    const pdfFilesArray = Array.from(files).filter(file => file.type === 'application/pdf');
    
    if (pdfFilesArray.length === 0) {
        alert('PDFファイルを選択してください。');
        return;
    }

    pdfFilesArray.forEach(file => {
        // 重複チェック
        const isDuplicate = pdfFiles.some(existingFile => 
            existingFile.name === file.name && existingFile.size === file.size
        );

        if (!isDuplicate) {
            pdfFiles.push(file);
        }
    });

    updateFileList();
    fileInput.value = ''; // ファイル選択をリセット
}

// ファイルリストの更新
async function updateFileList() {
    fileList.innerHTML = '';

    if (pdfFiles.length === 0) {
        fileListContainer.style.display = 'none';
        return;
    }

    fileListContainer.style.display = 'block';

    for (let index = 0; index < pdfFiles.length; index++) {
        const file = pdfFiles[index];
        const li = document.createElement('li');
        li.className = 'file-item';
        
        const fileSize = formatFileSize(file.size);
        
        li.innerHTML = `
            <div class="file-info">
                <div class="file-preview" id="preview-${index}">
                    <div class="file-preview-loading">読込中...</div>
                </div>
                <div class="file-details">
                    <div class="file-name">${file.name}</div>
                    <div class="file-size">${fileSize}</div>
                </div>
            </div>
            <button class="remove-btn" data-index="${index}">削除</button>
        `;

        fileList.appendChild(li);

        // プレビュー生成（非同期）
        generatePreview(file, index);
    }

    // 削除ボタンのイベントリスナー
    document.querySelectorAll('.remove-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.target.getAttribute('data-index'));
            removeFile(index);
        });
    });
}

// PDFプレビュー生成関数
async function generatePreview(file, index) {
    try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const page = await pdf.getPage(1); // 先頭ページ

        const scale = 0.5; // プレビューサイズ調整
        const viewport = page.getViewport({ scale: scale });

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        await page.render({
            canvasContext: context,
            viewport: viewport
        }).promise;

        // プレビューコンテナを取得して更新
        const previewContainer = document.getElementById(`preview-${index}`);
        if (previewContainer) {
            previewContainer.innerHTML = '';
            previewContainer.appendChild(canvas);
        }
    } catch (error) {
        console.error('プレビュー生成エラー:', error);
        const previewContainer = document.getElementById(`preview-${index}`);
        if (previewContainer) {
            previewContainer.innerHTML = '<div class="file-preview-loading">エラー</div>';
        }
    }
}

// ファイルサイズのフォーマット
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// ファイル削除
function removeFile(index) {
    pdfFiles.splice(index, 1);
    updateFileList();
}

// すべてクリア
clearBtn.addEventListener('click', () => {
    if (confirm('すべてのファイルをクリアしますか?')) {
        pdfFiles = [];
        updateFileList();
    }
});

// PDF結合
mergeBtn.addEventListener('click', async () => {
    if (pdfFiles.length < 2) {
        alert('結合するには2つ以上のPDFファイルが必要です。');
        return;
    }

    try {
        progressContainer.style.display = 'block';
        progressFill.style.width = '0%';
        progressText.textContent = '結合中...';
        mergeBtn.disabled = true;

        // PDF-libを使用してPDFを結合
        const { PDFDocument } = PDFLib;
        const mergedPdf = await PDFDocument.create();

        for (let i = 0; i < pdfFiles.length; i++) {
            const file = pdfFiles[i];
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await PDFDocument.load(arrayBuffer);
            const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
            
            copiedPages.forEach((page) => {
                mergedPdf.addPage(page);
            });

            // 進行状況の更新
            const progress = ((i + 1) / pdfFiles.length) * 100;
            progressFill.style.width = progress + '%';
        }

        // 結合されたPDFを保存
        const mergedPdfBytes = await mergedPdf.save();
        const blob = new Blob([mergedPdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);

        // ダウンロード
        const link = document.createElement('a');
        link.href = url;
        link.download = 'merged_' + new Date().getTime() + '.pdf';
        link.click();

        // クリーンアップ
        URL.revokeObjectURL(url);

        progressText.textContent = '結合完了！';
        
        setTimeout(() => {
            progressContainer.style.display = 'none';
            mergeBtn.disabled = false;
            progressFill.style.width = '0%';
        }, 2000);

    } catch (error) {
        console.error('PDF結合エラー:', error);
        alert('PDFの結合中にエラーが発生しました。\n' + error.message);
        progressContainer.style.display = 'none';
        mergeBtn.disabled = false;
    }
});
