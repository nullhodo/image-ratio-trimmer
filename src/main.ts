import { save } from '@tauri-apps/plugin-dialog';
import { writeFile, readFile } from '@tauri-apps/plugin-fs';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

declare const Cropper: any;

const dropZone = document.getElementById('drop-zone') as HTMLDivElement;
const editorContainer = document.getElementById('editor-container') as HTMLDivElement;
const imageElement = document.getElementById('image-element') as HTMLImageElement;
const toolbar = document.getElementById('toolbar') as HTMLElement;
const ratioButtons = document.querySelectorAll('.ratio-btn');
const saveBtn = document.getElementById('save-btn') as HTMLButtonElement;

let cropper: any = null;
let currentRatio: number = 1;

['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    document.body.addEventListener(eventName, (e) => e.preventDefault(), false);
});

async function setupDragDrop() {
    const webview = getCurrentWebviewWindow();

    await webview.onDragDropEvent((event) => {
        if (event.payload.type === 'enter' || event.payload.type === 'over') {
            dropZone.classList.add('dragover');
        } else if (event.payload.type === 'leave') {
            dropZone.classList.remove('dragover');
        } else if (event.payload.type === 'drop') {
            dropZone.classList.remove('dragover');

            const paths = event.payload.paths;
            if (paths && paths.length > 0) {
                const filePath = paths[0];
                const lowerPath = filePath.toLowerCase();
                if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg') || lowerPath.endsWith('.png') || lowerPath.endsWith('.webp')) {
                    loadTauriImage(filePath);
                }
            }
        }
    });
}

async function loadTauriImage(filePath: string) {
    try {
        const bytes = await readFile(filePath);
        const blob = new Blob([bytes]);
        const objectUrl = URL.createObjectURL(blob);

        dropZone.classList.add('hidden');
        editorContainer.classList.remove('hidden');
        toolbar.classList.remove('hidden');

        imageElement.onload = () => {
            initCropper();
        };
        imageElement.src = objectUrl;

    } catch (err) {
        console.error("画像の読み込みに失敗しました:", err);
        alert("画像の読み込みに失敗しました。");
    }
}

setupDragDrop();

function initCropper() {
    if (cropper) {
        cropper.destroy();
    }

    const savedRatio = localStorage.getItem('aspectRatio');
    if (savedRatio) {
        currentRatio = parseFloat(savedRatio);
    }

    updateRatioUI(currentRatio);

    cropper = new Cropper(imageElement, {
        aspectRatio: currentRatio,
        viewMode: 1,
        dragMode: 'move',
        guides: true,
        center: true,
        highlight: false,
        cropBoxMovable: true,
        cropBoxResizable: true,
        background: false,
    });
}

ratioButtons.forEach(button => {
    button.addEventListener('click', (e) => {
        const target = e.target as HTMLButtonElement;
        const ratio = parseFloat(target.dataset.ratio || '1');

        currentRatio = ratio;
        localStorage.setItem('aspectRatio', ratio.toString());

        if (cropper) {
            cropper.setAspectRatio(ratio);
        }
        updateRatioUI(ratio);
    });
});

function updateRatioUI(activeRatio: number) {
    ratioButtons.forEach(btn => {
        const htmlBtn = btn as HTMLElement;
        const btnRatio = parseFloat(htmlBtn.dataset.ratio || '1');
        if (Math.abs(btnRatio - activeRatio) < 0.01) {
            htmlBtn.classList.add('active');
        } else {
            htmlBtn.classList.remove('active');
        }
    });
}

saveBtn.addEventListener('click', async () => {
    if (!cropper) return;

    const canvas = cropper.getCroppedCanvas({
        imageSmoothingEnabled: true,
        imageSmoothingQuality: 'high',
    });

    if (!canvas) {
        alert("画像の処理に失敗しました。");
        return;
    }

    // 現在の比率に応じた文字列を特定
    let ratioText = 'custom';
    if (Math.abs(currentRatio - 1.0) < 0.01) {
        ratioText = '1x1';
    } else if (Math.abs(currentRatio - 1.3333333333333333) < 0.01) {
        ratioText = '4x3';
    } else if (Math.abs(currentRatio - 1.7777777777777777) < 0.01) {
        ratioText = '16x9';
    }

    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');

    const timestamp = `${yyyy}${mm}${dd}_${hh}${min}${ss}`;
    const defaultFileName = `trimmed_${ratioText}_${timestamp}.png`;

    try {
        const savePath = await save({
            defaultPath: defaultFileName,
            filters: [{
                name: 'Image',
                extensions: ['png']
            }]
        });

        if (!savePath) return;

        canvas.toBlob(async (blob: Blob | null) => {
            if (blob) {
                const arrayBuffer = await blob.arrayBuffer();
                const bytes = new Uint8Array(arrayBuffer);
                await writeFile(savePath, bytes);

                alert("画像を保存しました！\n" + savePath);
            }
        }, 'image/png');

    } catch (error) {
        console.error('保存中にエラーが発生しました:', error);
        alert("保存中にエラーが発生しました。");
    }
});
