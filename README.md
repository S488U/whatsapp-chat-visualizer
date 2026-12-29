# WhatsApp Chat Visualizer

> **A modern, privacy-first WhatsApp chat viewer that runs 100% locally in your browser.**  
> Upload any exported `.zip`, `.txt`, `.json`, or decrypted Android `msgstore.db` file and explore it inside a faithful WhatsApp replica—with zero servers, zero uploads, and rich analytics.

**🌐 Live Demo:** [https://wa-chat-visualizer.vercel.app](https://wa-chat-visualizer.vercel.app)

![Live Demo](https://img.shields.io/badge/Live_Demo-wa--chat--visualizer.vercel.app-134d37?style=flat-square&logo=vercel&logoColor=white)
![Built with React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-ready-000000?style=flat-square&logo=bun&logoColor=white)
![Privacy](https://img.shields.io/badge/Privacy-100%25_Local-134d37?style=flat-square)
![Vibe Coded](https://img.shields.io/badge/Made_with-Vibe_Coding-blueviolet?style=flat-square)

---

## ✨ Built with Vibe Coding

This **entire project was created by vibe coding**—iteratively designed, built, refined, and polished through natural-language prompts and rapid feedback loops with AI. Every feature, parser edge case, visual tweak, responsive breakpoint, and refactor evolved conversationally from an initial idea into a complete client-side web app.

---

## 🔒 Privacy First

Your personal chats **never leave your device**.

- No backend, no API calls, no analytics, no cloud uploads.
- `.zip` archives are extracted lazily on demand via `jszip` inside your browser.
- Decrypted Android `msgstore.db` SQLite backups are parsed locally via lazy-loaded `sql.js` WebAssembly (`public/sql-wasm.wasm` — no external CDN).
- Saved chats are persisted strictly inside your browser's **IndexedDB**, and custom names, avatars, starred messages, and theme preferences stay in `localStorage`. You can clear everything with one click.

---

## 🚀 Features

### Faithful Modern WhatsApp UI
- **Modern Dark & Light Themes** — Deeper obsidian-slate dark mode (`#0b1014`), charcoal incoming bubbles (`#1f272a`), forest-emerald outgoing bubbles (`#134d37`), sky-blue read ticks & playhead (`#53bdeb`), automatic **System / Light / Dark** switching with FOUC prevention.
- **Responsive Ultra-Thin Doodle Wallpaper** — Bespoke airy monoline line-art wallpapers tailored for **mobile (`9:16`)**, **tablet (`4:3`)**, and **desktop (`16:9`)** screens, tinted per theme via CSS `mask-image` (toggleable anytime).
- **2-Minute Conversational Grouping** — Consecutive bursts from the same sender within 2 minutes cluster cleanly with corner tails only on the first bubble.
- **Full Responsive Design** — Single-pane flow on mobile (`< 768px`, `100dvh`, safe-area padding), 2-pane split on tablet/compact laptops (`768px–1279px`), and full 3-pane layout on desktop (`>= 1280px`) with zero lost features.

### Supported Input Formats
- **WhatsApp `.zip` archives** (with photos, videos, `.webp` animated stickers, `.opus` voice notes, PDFs, DOCX, and other documents—handles spaced filenames and extensionless trailing-dot files with magic-byte PDF sniffing).
- **Plain `.txt` transcripts** (both **Android** `DD/MM/YY, HH:MM am/pm - Name: ...` including `\u202f` narrow spaces and **iOS** `[DD/MM/YY, HH:MM:SS AM] Name: ...` with invisible BiDi/LRM mark stripping and automatic `DD/MM` vs `MM/DD` detection).
- **Structured `.json` exports** (enables **real quoted reply cards** with click-to-jump and **emoji reaction pills**).
- **Decrypted Android `msgstore.db` / `.sqlite` / `.sqlite3`** (lazy-loaded WebAssembly SQLite supporting both modern `message` / `message_quoted` / `message_add_on_reaction` and legacy `messages` / `messages_quotes` schemas, with a searchable multi-select chat picker dialog).

### Rich Message & Media Support
- **Voice Notes**:
  - Smooth **60fps** dual-layer clipped waveform animation (`requestAnimationFrame` + CSS custom property—zero choppy re-renders).
  - Click **or** drag-to-seek (`touch-none` pointer capture) while playing or paused.
  - Persistent audio controller: scrolling away never stops playback.
  - **Pinned Mini Voice Bar** below the header showing Play/Pause, speaker name, live elapsed/total time, `1x / 1.5x / 2x` speed cycle, close button, and click-to-jump back to the message.
  - **Continuous sequential auto-play** across back-to-back voice notes (works across both sender and receiver!).
- **Photos, Videos & PDFs**: Edge-to-edge rounded cards, full-screen `<dialog>` lightbox with keyboard navigation (`←` / `→` / `Esc`), zoom toggle, filmstrip thumbnails, inline PDF preview, and right-click / header **Export**.
- **Stickers**: Borderless `.webp` stickers (animated supported!) with separate pill timestamp underneath; click any sticker in chat or the Stickers tab for a larger **Sticker Preview Modal**.
- **Special Messages**: `<This message was edited>` indicator, deleted messages, `<Media omitted>` (with captions), view-once (`null` → half-dashed `1` icon), shared `location:` map cards, calls, **vCard (`BEGIN:VCARD`) contact cards**, **Polls (`POLL:`)** with vote bars, emoji-only jumbo scaling, WhatsApp formatting (`*bold*`, `_italic_`, `~strike~`, `` `code` ``), clickable URLs, and clickable **`@mentions`** (jumps to that person's previous message).

### Sharing, Context Menus & Personalization
- **Share Chat as PNG (Single & Multi-Select)** — Right-click (or long-press on mobile) any message → **Share as PNG**, or choose **Select messages** to pick multiple bubbles and render a crisp **2× Retina** WhatsApp-styled PNG card with Dark/Light toggle, optional header, **Copy** to clipboard, and **Download PNG**.
- **Right-Click & Mobile Long-Press Menu** — Star/unstar message, export photo/video/voice/sticker/document, open in viewer, copy text, open link, jump to reply, or rename sender.
- **Custom Display Names & Profile Photos** — Replace phone numbers with real names and upload custom avatars (`160×160` resized locally in `localStorage`) across every panel and chart.
- **Starred Messages** — Bookmark important messages locally with a dedicated **Starred** tab in Chat Info.
- **Swap Perspective** — One-click toggle to choose which participant renders on the outgoing right side.

### Search, Analytics & Reports
- **Enhanced Search (`Ctrl/Cmd + F`)** — Match highlighting, **regex (`.*`)** toggle, sender filter, date-jump picker, and quick type chips (**All**, **Photos**, **Videos**, **Voice**, **Docs**, **Links**, **Deleted**, **Starred**).
- **Chat Info & Stats Drawer**:
  - Overview metrics (messages, words, active days, longest streak, busiest day, participant split).
  - **Per-person filterable Activity by Hour, Activity by Day, and Top Emojis** (works for both 1:1 and group chats!).
  - **Calendar Heatmap & From/To Date-Range Filter** that dynamically filters the live chat timeline.
  - Dedicated **Starred**, **Media**, **Audio** (per-person filter, play, jump, download), **Docs**, **Links**, and **Stickers** (per-person filter, usage counts, larger preview) tabs.
  - **Export Reports** — Download **CSV**, standalone **HTML**, or **Print / PDF** (respecting active date-range filters).

---

## 🛠️ Tech Stack

| Tool | Purpose |
| --- | --- |
| **Vite 8** | Fast dev server, HMR, and production bundling |
| **React 19 + TypeScript** | Modular, reusable UI components |
| **Tailwind CSS v4** | Utility styling + custom `color-scheme` / `light-dark()` tokens |
| **@tanstack/react-virtual** | Smooth virtualized scrolling for large chat histories |
| **JSZip** | Lazy client-side `.zip` extraction & media blob caching |
| **sql.js (WebAssembly)** | Lazy-loaded local SQLite reader for decrypted `msgstore.db` |
| **Lucide React** | Clean UI iconography |
| **Bun** | Package management and scripts |

---

## 📦 Getting Started

```bash
git clone https://github.com/S488U/whatsapp-chat-visualizer.git
cd whatsapp-chat-visualizer

# Install dependencies
bun install

# Start the development server
bun run dev

# Type-check and build for production
bun run build

# Lint source files
bun run lint
```

Open the local URL printed by Vite (typically `http://localhost:5173/`) and drop in a WhatsApp export!

---

## 📤 How to Export a WhatsApp Chat

- **Android**: Open chat → `⋮` → **More** → **Export chat** → **Include media** (`.zip`) or **Without media** (`.txt`).
- **iOS**: Open chat → tap contact/group name → **Export Chat** → **Attach Media** (`.zip`) or **Without Media**.

### Optional `.json` Format (for Reply Quotes & Reactions)

Standard WhatsApp `.txt`/`.zip` exports strip reply references and emoji reactions. If you have a structured `.json` export (e.g., from a companion script or browser extension), drop it right in using this flexible schema:

```json
{
  "title": "Team Design",
  "messages": [
    {
      "id": "m1",
      "sender": "Alex",
      "text": "Should we ship tonight?",
      "timestamp": "2026-12-29T18:00:00Z"
    },
    {
      "id": "m2",
      "sender": "Sam",
      "text": "Yes, build is green!",
      "timestamp": "2026-12-29T18:01:00Z",
      "replyTo": "m1",
      "reactions": [
        { "emoji": "🔥", "sender": "Alex" },
        { "emoji": "👍", "count": 2 }
      ]
    }
  ]
}
```

---

## 📂 Project Structure

```text
src/
├── components/
│   ├── info/
│   │   ├── AudioListSection.tsx       # Filterable audio/voice tab
│   │   ├── CalendarHeatmapSection.tsx # Activity heatmap & date-range filter
│   │   ├── ContactsAliasSection.tsx   # Rename contacts & upload avatars
│   │   ├── ExportReportSection.tsx    # CSV / HTML / Print-PDF export
│   │   ├── FilterPills.tsx            # Reusable All + per-sender pill bar
│   │   ├── StarredSection.tsx         # Bookmarked messages tab
│   │   └── StickerGridSection.tsx     # Filterable stickers tab
│   ├── Avatar.tsx                     # Custom photo or initials avatar
│   ├── ChatSearchBar.tsx              # Regex, chips, sender & date search
│   ├── ChatView.tsx                   # Main virtualized chat panel
│   ├── DatabaseChatPickerDialog.tsx   # msgstore.db chat selector modal
│   ├── EmptyState.tsx                 # Drag-and-drop upload view
│   ├── InfoDrawer.tsx                 # Right-side stats, media & settings drawer
│   ├── MediaLightbox.tsx              # Full-screen image, video & PDF viewer
│   ├── MessageBubble.tsx              # All message types + long-press
│   ├── MessageContextMenu.tsx         # Right-click / long-press actions
│   ├── MiniVoiceBar.tsx               # Pinned voice player below header
│   ├── SharePngDialog.tsx             # X-style PNG card preview & export
│   ├── StickerPreviewDialog.tsx       # Larger animated sticker modal
│   ├── VoiceNoteBubble.tsx            # 60fps clipped waveform & drag-seek
│   └── WhatsAppGlyphs.tsx             # Logo, ticks, tails & View Once icon
├── hooks/
│   ├── useMediaUrl.ts                 # Lazy blob URL loader
│   └── useTheme.ts                    # System / Light / Dark controller
├── lib/
│   ├── sqlite/
│   │   ├── msgstoreParser.ts          # Lazy sql.js Android DB parser
│   │   └── schemaDetect.ts            # Modern vs legacy schema detector
│   ├── exportChatPng.ts               # High-DPI 2x canvas PNG renderer
│   ├── exportReport.ts                # CSV / HTML / Print-PDF generators
│   ├── formatText.tsx                 # Formatting, URLs, @mentions & search highlight
│   ├── indexedDbStore.ts              # Local persistence for uploaded files
│   ├── types.ts                       # Shared TypeScript interfaces
│   ├── voicePlayerStore.ts            # Persistent audio & sequential auto-play
│   ├── whatsappParser.ts              # Android/iOS .txt & .json parser
│   └── zipLoader.ts                   # Lazy JSZip loader + PDF magic-byte sniffing
├── App.tsx
├── index.css                          # Modern color-scheme & responsive wallpaper CSS
└── main.tsx
```

---

## ⚠️ Notes & Limitations

- Standard WhatsApp `.zip`/`.txt` exports do **not** include reply/quote IDs, emoji reactions, or read-receipt states.
- For `msgstore.db` imports, backups must already be **decrypted** (`.crypt14`/`.crypt15` encrypted backups cannot be read directly). Media binaries aren't embedded inside `msgstore.db`, so media rows display clean placeholders with filenames when present.
- All code is compiled and tested locally; contributions and pull requests are welcome.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
