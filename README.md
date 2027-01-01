# ThreadBook

I built **ThreadBook** as my own offline digital notebook and personal workspace. It started as a simple Flask and SQLite project because I wanted one calm, private place on my own machine for saving scripts, keeping study notes, writing things down, and journaling without relying on cloud apps or subscriptions.

Over time I rebuilt the interface into a fast offline React app with a lightweight desktop launcher so it opens in its own window on both Linux and Windows. Having everything stored locally in SQLite—and always ready offline—has made it my daily home for keeping thoughts, code snippets, and long-term notes organized in one place.

---

## Install & Run

### Requirements
- **Python 3.10+**
- Any Chromium-based browser (**Chromium**, **Chrome**, **Edge**, or **Brave**) for the standalone app window

### 1. Clone the repository
```bash
git clone https://github.com/RaqinAlAsraar/threadbook.git
cd threadbook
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
