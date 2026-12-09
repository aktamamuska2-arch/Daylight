# Daylight — Personal Productivity Workspace (Web & Windows Tauri 2 Desktop)

Daylight is a local-first personal productivity workspace combining an Overview dashboard, Schedule manager, Tasks board, Markdown Notes editor, Groq-powered AI assistant, and local Reminders into a single fast desktop-first application.

Daylight supports two runtimes from the same codebase:
1. **Native Windows Desktop App (Tauri 2 + Rust + SQLite)** — standalone `.exe` (NSIS) and `.msi` installers with native window resizing (Compact & Expanded), Always-on-Top pinning, System Tray, Global Shortcuts, Windows Credential Manager API key vault, background Windows toast reminders, and autostart.
2. **Browser Preview (React + Vite + Express + IndexedDB)** — instant web preview backed by Dexie.js/IndexedDB and the local Express Groq proxy.

---

## 1. Prerequisites (Windows 10 / 11 Desktop Build)

To build and run the native Windows desktop app locally, install:

1. **Node.js 20+** (or **Bun 1.1+**)
2. **Rust Toolchain (`rustup`, `cargo`, `rustc`)**:
   - Install from [https://rustup.rs/](https://rustup.rs/)
3. **Microsoft C++ Build Tools (MSVC)**:
   - Install **Visual Studio Build Tools 2022** with the **Desktop development with C++** workload (Windows 10/11 SDK + MSVC v143).
4. **Microsoft Edge WebView2 Runtime**:
   - Pre-installed on Windows 11 and most Windows 10 systems. If missing, install the Evergreen Bootstrapper from Microsoft.

> **Note:** Compiling `.exe` / `.msi` installers for Windows requires running on Windows (or a configured Windows cross-compilation target). Browser preview (`npm run dev`) works on Linux, macOS, and Windows.

---

## 2. Installation

Clone the repository and install JavaScript dependencies:

```bash
npm install
# or with Bun:
bun install
```

---

## 3. Running in Browser Preview Mode

Browser mode runs Vite + the Express Groq proxy on `http://localhost:3000` with IndexedDB (Dexie.js) persistence.

1. Configure your Groq API key in a local `.env` file (or environment variable):
   ```env
   GROQ_API_KEY="gsk_your_groq_api_key_here"
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` in your browser.

---

## 4. Running & Building the Native Windows Desktop App (Tauri 2)

### Launch Desktop App in Development Mode

```bash
npm run desktop:dev
# or:
bun run desktop:dev
```

This starts Vite on `http://127.0.0.1:3000` (`npm run dev:web`) and launches the native Tauri 2 Rust window pointing directly at it. No external Express server is required in desktop mode.

### Build Windows Installers (`.exe` / `.msi`)

```bash
npm run desktop:build
# or:
bun run desktop:build
```

Generated installers will appear under:
- `src-tauri/target/release/bundle/nsis/Daylight_0.1.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/Daylight_0.1.0_x64_en-US.msi`

---

## 5. Architecture Overview

| Layer | Browser Preview (`npm run dev`) | Windows Desktop (`Tauri 2`) |
| :--- | :--- | :--- |
| **UI & State** | React 19, Tailwind CSS v4, Zustand | Same React 19 UI inside WebView2 |
| **Database** | IndexedDB via `DexieStorageProvider` | SQLite (`sqlite:daylight.db`) via `TauriSqliteStorageProvider` |
| **Groq AI** | Express `/api/groq/*` proxy (`server.ts`) | Native Rust `reqwest` HTTPS client (`src-tauri/src/services/groq.rs`) |
| **API Key Storage** | `.env` / server `process.env.GROQ_API_KEY` | Windows Credential Manager (`keyring` crate) |
| **Window Modes** | Responsive CSS frame (`420×680` / `1000×720`) | Native OS window resizing + monitor bounds clamping |
| **Reminders** | In-app timer + Web Notification API | Background Tokio loop (`rusqlite`) + Windows toast notifications |

---

## 6. Hybrid Window Modes

Daylight remembers your last selected mode, dimensions, and on-screen position:

- **Compact Mode** (Default `420 × 680 px`, minimum `360 × 500 px`): Floating productivity widget ideal for pinning Always-on-Top (`Pin` button in header).
- **Expanded Mode** (Default `1000 × 720 px`, minimum `760 × 560 px`): Full workspace with left navigation sidebar.

Switch modes anytime via the top-right **Compact / Expand** button, `Alt+W`, or the System Tray menu.

---

## 7. Groq AI Setup & Default Model

- **Default model**: `qwen/qwen3.8-27b` (configurable in **Settings → Groq AI Connection** or the AI Assistant model selector).
- **Desktop mode**: Open **Settings → Groq AI Connection**, paste your Groq API key (`gsk_...`), and click **Save Key**. It is stored securely in **Windows Credential Manager** (`daylight-desktop` service) and is never sent back to React or stored in SQLite.
- **Browser mode**: Set `GROQ_API_KEY` in `.env` (or AI Studio Secrets) and restart the server.

---

## 8. System Tray, Autostart & Global Shortcuts (Desktop)

- **System Tray**:
  - Left-click tray icon: Restores & focuses Daylight.
  - Right-click menu: Open Daylight, Toggle Compact / Expanded, Toggle Always on Top, Quick Add Task, Open Today's Schedule, Quit Daylight.
  - **Close to Tray**: Closing the window hides Daylight to the tray so reminders keep firing (configurable in Settings).
- **Default Global Shortcuts** (customizable in **Settings → Global Windows Shortcuts**):
  - `Ctrl+Alt+D` — Show / Hide Daylight window
  - `Ctrl+Alt+N` — Open Daylight to Notes (Quick Note)
  - `Ctrl+Alt+T` — Open Daylight to Tasks (Quick Task)
- **Windows Startup**: Toggle **Launch automatically at Windows startup** in Settings (supports starting minimized via `--minimized`).

---

## 9. Local Data Location & Backups

- **Windows SQLite Database**: `%APPDATA%\com.daylight.desktop\daylight.db`
- **Export JSON**: **Settings → Local Storage, Export & Import → Export JSON** downloads a full backup bundle (`tasks`, `events`, `notes`, `tags`, `chatSessions`, `chatMessages`, `reminders`, `preferences`).
- **Import JSON**: Selecting a backup JSON prompts you to **Merge into existing workspace** (non-destructive) or **Replace existing workspace**.

---

## 10. Troubleshooting

- **`cargo` or `rustc` not found**: Install Rust from [rustup.rs](https://rustup.rs/) and reopen your terminal.
- **Linker error `link.exe` not found during `desktop:build`**: Install **Visual Studio Build Tools 2022** with **Desktop development with C++**.
- **Global shortcut conflict warning**: Another Windows app (e.g., PowerToys or Discord) already claimed that hotkey; change it in **Settings → Global Windows Shortcuts** and click **Apply Shortcuts**.
- **Groq returns 401 / model error**: Verify your `gsk_...` key via **Settings → Test Connection** and ensure the selected model is enabled in your Groq account (default: `qwen/qwen3.8-27b`).
