// src/main/main.js
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fsp = require('fs/promises');
const Database = require('better-sqlite3');

// --- Configuration ---
// PASTE THE FUNCTION URL YOU COPIED FROM AWS API GATEWAY HERE
const API_GATEWAY_URL = 'https://t34juxmkp8.execute-api.ap-south-1.amazonaws.com/default/localLensProcessor';

const isDev = !app.isPackaged;
const dbPath = path.join(app.getPath('userData'), 'locallens.db');
const db = new Database(dbPath);

// Create DB if not exists
db.exec(`
  CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    type TEXT,
    size INTEGER,
    created_at DATETIME,
    modified_at DATETIME,
    indexed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    description TEXT,
    keywords TEXT
  )
`);

// --- Utility Functions ---
const IMAGE_EXTENSIONS = new Set(['.png', '.jpeg', '.jpg', '.webp', '.gif']);

async function getFilesInDirectory(dirPath) {
    const IGNORED_DIRS = new Set(['node_modules', '.git', '.vscode', '$RECYCLE.BIN', 'System Volume Information']);
    let allFiles = [];
    try {
        const items = await fsp.readdir(dirPath, { withFileTypes: true });
        for (const item of items) {
            const fullPath = path.join(dirPath, item.name);
            if (item.isDirectory()) {
                if (!IGNORED_DIRS.has(item.name)) {
                    allFiles = allFiles.concat(await getFilesInDirectory(fullPath));
                }
            } else if (IMAGE_EXTENSIONS.has(path.extname(item.name).toLowerCase())) {
                allFiles.push(fullPath);
            }
        }
    } catch (error) {
        console.error(`Error reading directory ${dirPath}:`, error);
    }
    return allFiles;
}

// --- THIS FUNCTION IS NOW UPDATED TO USE THE AWS BACKEND ---
async function processImageFile(filePath) {
    try {
        console.log(`[Main Process] Processing file via backend: ${path.basename(filePath)}`);
        const stats = await fsp.stat(filePath);
        const extension = path.extname(filePath).toLowerCase();
        let ext = extension.substring(1);
        if (ext === "jpg") ext = "jpeg";

        const imageData = Buffer.from(await fsp.readFile(filePath)).toString("base64");

        // Make a network request to your secure Lambda function
        const response = await fetch(API_GATEWAY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                imageData: imageData,
                mimeType: `image/${ext}`
            })
        });

        if (!response.ok) {
            throw new Error(`Backend returned an error: ${response.statusText}`);
        }

        const result = await response.json();
        const fullText = result.description || '';
        
        const [description, keywords] = fullText.includes('Keywords:')
            ? fullText.split('Keywords:').map(s => s.trim())
            : [fullText.trim(), ''];

        const upsertStmt = db.prepare(`
            INSERT OR REPLACE INTO files (path, name, type, size, created_at, modified_at, description, keywords)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        upsertStmt.run(
            filePath,
            path.basename(filePath),
            extension,
            stats.size,
            stats.birthtime.toISOString(),
            stats.mtime.toISOString(),
            description,
            keywords.toLowerCase()
        );

    } catch (error) {
        console.error(`[Main Process] Failed to process file ${filePath}:`, error.message);
    }
}


// --- IPC Handlers ---
ipcMain.handle('get-app-version', () => app.getVersion());

ipcMain.handle('dialog:openDirectory', async (event) => {
    const mainWindow = BrowserWindow.fromWebContents(event.sender);
    try {
        const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory']
        });
        if (canceled || filePaths.length === 0) {
            return db.prepare('SELECT * FROM files ORDER BY indexed_at DESC').all();
        }
        const directoryPath = filePaths[0];
        const getIndexedStmt = db.prepare(`SELECT path, modified_at, size FROM files WHERE path LIKE ?`);
        const indexedRows = getIndexedStmt.all(`${directoryPath}%`);
        const indexedFileMap = new Map(indexedRows.map(row => [row.path, row]));
        const filesOnDisk = await getFilesInDirectory(directoryPath);
        const filesOnDiskSet = new Set(filesOnDisk);
        console.log(`[Main Process] Found ${filesOnDisk.length} files on disk. Comparing with ${indexedFileMap.size} indexed files.`);
        const filesToIndex = [];
        for (const filePath of filesOnDisk) {
            const stats = await fsp.stat(filePath);
            const indexedFile = indexedFileMap.get(filePath);
            if (!indexedFile || indexedFile.modified_at !== stats.mtime.toISOString() || indexedFile.size !== stats.size) {
                filesToIndex.push(filePath);
            }
        }
        console.log(`[Main Process] Found ${filesToIndex.length} new or modified files to index.`);
        const CONCURRENCY_LIMIT = 5;
        for (let i = 0; i < filesToIndex.length; i += CONCURRENCY_LIMIT) {
            const chunk = filesToIndex.slice(i, i + CONCURRENCY_LIMIT);
            console.log(`[Main Process] Processing a batch of ${chunk.length} files...`);
            await Promise.all(chunk.map(filePath => processImageFile(filePath)));
        }
        const deleteStmt = db.prepare('DELETE FROM files WHERE path = ?');
        for (const indexedPath of indexedFileMap.keys()) {
            if (!filesOnDiskSet.has(indexedPath)) {
                console.log(`[Main Process] Removing deleted file from index: ${path.basename(indexedPath)}`);
                deleteStmt.run(indexedPath);
            }
        }
        console.log('[Main Process] Indexing complete.');
        return db.prepare('SELECT * FROM files ORDER BY indexed_at DESC').all();
    } catch (e) {
        console.error('Error in dialog:openDirectory:', e);
        return [];
    }
});

ipcMain.handle('search:semantic', (event, term) => {
    try {
        if (!term || term.trim() === '') {
            return db.prepare('SELECT * FROM files ORDER BY indexed_at DESC').all();
        }
        const words = term.trim().toLowerCase().split(/\s+/);
        const conditions = words.map(() => '(LOWER(description) LIKE ? OR LOWER(keywords) LIKE ?)');
        const whereClause = conditions.join(' AND ');
        const sql = `SELECT * FROM files WHERE ${whereClause} ORDER BY indexed_at DESC`;
        const stmt = db.prepare(sql);
        const params = words.flatMap(word => [`%${word}%`, `%${word}%`]);
        return stmt.all(...params);
    } catch (e) {
        console.error('Error in search:semantic:', e);
        return [];
    }
});

ipcMain.handle('file:getImageData', async (event, filePath) => {
    try {
        const extension = path.extname(filePath).substring(1).toLowerCase();
        const mimeType = `image/${extension === 'jpg' ? 'jpeg' : extension}`;
        const data = await fsp.readFile(filePath);
        const base64 = data.toString('base64');
        return `data:${mimeType};base64,${base64}`;
    } catch (error) {
        console.error(`Failed to read image data for ${filePath}:`, error);
        return null;
    }
});

// --- Main Window Creation ---
if (app.isPackaged) {
    app.commandLine.appendSwitch('no-sandbox');
}

function createWindow() {
    const preloadPath = path.join(__dirname, '../preload/preload.js');
    const mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: preloadPath,
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    if (isDev) {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
    } else {
        const indexPath = path.join(__dirname, '../../dist/index.html');
        console.log('[Local Lens] Loading from:', indexPath);
        mainWindow.loadFile(indexPath);
    }
}

// --- App Lifecycle ---
app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});
