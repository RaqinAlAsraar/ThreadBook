# ThreadBook

I built **ThreadBook** as my own offline digital notebook and personal workspace. It started as a simple Flask and SQLite project because I wanted one calm, private place on my own machine for saving scripts, keeping study notes, writing things down, and journaling without relying on cloud apps or subscriptions.

Over time I rebuilt the interface into a fast offline React app with a lightweight desktop launcher so it opens in its own window on both Linux and Windows. Having everything stored locally in SQLite—and always ready offline—has made it my daily home for keeping thoughts, code snippets, and long-term notes organized in one place.

---

## Features

- **Structured Offline Workspace**: Organize notes into **Notebooks → Sections → Threads → Blocks**, stored locally in SQLite with bundled offline fonts and CSS.
- **Standalone Desktop Window**: 1-click launchers for **Linux** (`ThreadBook.sh` / `ThreadBook.desktop`) and **Windows** (`ThreadBook.bat` with Desktop & Start Menu shortcuts) that auto-install dependencies into `.venv`.
- **Writer Pad & Templates**: Fullscreen and docked Markdown editor with Split Live Preview, `Ctrl` shortcuts, above-line word & `[[Wiki-Link]]` autocomplete, custom **Block Templates**, and **Auto / Custom / No Date** block controls + quick date titles.
- **Dynamic Thread Elements**: Insert interactive **Monthly Activity Heatmaps**, **Live Metric Charts** (Line/Bar), **Auto-Linked Milestone Bars**, **Book/Course & Daily Focus Trackers**, and **Mind-Map / Tree Charts**.
- **Organization & Recall**: **Star Book**, pinning across all levels, per-thread persistent sorting, `#tags`, **Move / Copy**, **Block Outline**, distraction-free **Zen Mode**, **Trash with Undo**, and **Global Search (`Ctrl+K`)**.
- **Import, Export & Backups**: Import single or multiple `.md` files, export to **`.md`**, **`.html`**, or **`.docx`**, and export/restore full **`.zip` workspace backups** in **Settings**.
- **Themes & Motion Controls**: **Classic**, **Library**, and **Midnight** themes, **Literata Serif** / **Plus Jakarta Sans** typography, and a **Disable Animations** toggle.

---

## Install & Run

### Requirements
- **Python 3.10+**
- Any Chromium-based browser (**Chromium**, **Chrome**, **Edge**, or **Brave**) for the standalone app window

### 1. Clone the repository
```bash
git clone https://github.com/RaqinAlAsraar/ThreadBook.git
cd ThreadBook
```

### 2. Launch ThreadBook
On first launch, the launcher automatically creates `.venv` and installs the Python packages from `requirements.txt`.

**Linux:**
```bash
chmod +x ThreadBook.sh
./ThreadBook.sh
```
*(Optional: copy `ThreadBook.desktop` to `~/.local/share/applications/` to launch from your app menu.)*

**Windows:**
Double-click `ThreadBook.bat`, or run in Command Prompt:
```bat
ThreadBook.bat
```

**Manual (any OS):**
```bash
python3 launcher.py
```

---

## AI Harness Integration (Optional)

If you use an AI coding agent (such as OpenCode or Claude Code), point it to [threadbook.md](threadbook.md) so it knows how to read, search, and write notes directly into your local ThreadBook instance.

---

## License

MIT License — see [LICENSE](LICENSE).
