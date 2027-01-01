---
name: threadbook
description: Interact with the local ThreadBook notebook app (read, search, create, edit, organize, import .md files, and add dynamic progress/mindmap blocks via its HTTP API). Use whenever the user asks to save notes, scripts, writeups, tasks, or files into ThreadBook, or query their ThreadBook notebooks.
---

# ThreadBook Harness Skill

ThreadBook is a local-first Flask + SQLite + React digital notebook running at `http://127.0.0.1:5055` (or the port chosen by `launcher.py`).

## 1. Check or Start ThreadBook

Verify the server is running:
```bash
curl -s http://127.0.0.1:5055/api/config
```
If not running, start it in the background from the repo root:
```bash
python3 app.py
```
Wait until `/api/config` returns `200 OK` before issuing API calls.

## 2. Hierarchy & Data Model

`Notebook` → optional `Section` (folder) → `Thread` → `Block`
- **Tags**: `tags` array of lowercase strings (`["python", "notes"]`) on Threads and Blocks.
- **Wiki-Links**: Link to another thread inside Markdown using `[[Thread Name]]` or `[[Thread Name|THREAD_ID]]`.
- **Soft Delete**: `DELETE` endpoints move items to **Trash** (`deleted_at`); they can be restored via `/api/trash/restore`.

## 3. Core Read & Search Endpoints

- **Full workspace tree**: `GET /api/tree`
  Returns `{ notebooks: [{ id, name, color, is_pinned, sections: [{ id, name, threads }], threads }], starred_count, trash_count }`.
- **List notebooks**: `GET /api/notebooks`
- **Read notebook**: `GET /api/notebook/<nb_id>`
- **Read section**: `GET /api/section/<sec_id>`
- **Read thread + blocks**: `GET /api/thread/<th_id>`
- **Global search (text or `#tag`)**: `GET /api/search?q=<query>` or `GET /api/search?tag=<tag>`
- **List all tags**: `GET /api/tags`
- **Wiki-link targets**: `GET /api/wiki-targets`
- **Thread backlinks**: `GET /api/thread/<th_id>/backlinks`

## 4. Writing & Organizing Content

### Create Notebook / Section / Thread
- `POST /api/notebook`
  `{"name": "My Notes", "color": "#592721"}`
- `POST /api/item` (Section)
  `{"type": "section", "name": "Week 1", "notebook_id": 1}`
- `POST /api/item` (Thread)
  `{"type": "thread", "name": "Lecture Notes", "notebook_id": 1, "section_id": 2, "tags": ["study"]}`

### Write or Update a Block
- `POST /api/block`
  ```json
  {
    "thread_id": 5,
    "title": "Quick Script",
    "author": "AI Assistant",
    "content": "## Overview\nStandard GitHub-flavored Markdown...\n- [ ] Follow up",
    "tags": ["script"],
    "show_date": true,
    "is_pinned": false
  }
  ```
  - Optional `timestamp` (epoch milliseconds) sets a custom block date (used by heatmaps).
  - Set `"show_date": false` to omit the date on undated reference blocks.
- `PUT /api/block/<block_id>` — update `title`, `author`, `content`, `tags`, `show_date`, `timestamp`, or `is_pinned` (max 5 pinned blocks per thread).

### Import `.md` Files Directly into a Thread
- `POST /api/thread/<th_id>/import`
  ```json
  {
    "blocks": [
      {"title": "Part 1", "author": "AI", "content": "...", "is_pinned": false}
    ]
  }
  ```

### Move, Copy, Trash, Restore
- **Move thread**: `POST /api/thread/<th_id>/move` with `{"notebook_id": 2, "section_id": null}`
- **Move or copy block**: `POST /api/block/<b_id>/move` with `{"target_thread_id": 8, "mode": "move" | "copy"}`
- **Soft-delete**: `DELETE /api/notebook/<id>`, `DELETE /api/item/<section|thread>/<id>`, `DELETE /api/block/<id>`
- **Restore from Trash**: `POST /api/trash/restore` with `{"type": "notebook|section|thread|block", "id": 1}`

## 5. Adding Dynamic Elements

Dynamic elements are stored inside a `tb-element` fenced code block in `Block.content`:

````markdown
```tb-element
{
  "kind": "milestone",
  "title": "Sprint Goals",
  "mode": "auto-tasks",
  "current": 0,
  "target": 10,
  "unit": "tasks"
}
```
````

Supported `kind` values:
- `"heatmap"`: Monthly calendar (`mode`: `"auto"` or `"manual"`, `selectedMonth`: `"YYYY-MM"`, `entries`: `{"YYYY-MM-DD": 1..4}`)
- `"metric-chart"`: Line/Bar SVG chart (`chartType`: `"line"` or `"bar"`, `source`: `"manual"` or `"auto-blocks"`, `unit`, `points`: `[{"date": "YYYY-MM-DD", "value": 3, "note": "..."}]`)
- `"milestone"`: Progress bar (`mode`: `"auto-tasks"` or `"manual"`, `current`, `target`, `unit`)
- `"tracker"`: Book/Course (`variant`: `"course"`, `current`, `total`, `unit`, `status`, `rating`) or Check-in (`variant`: `"checkin"`, `logs`: `[{"date": "YYYY-MM-DD", "focus": 4, "energy": 4}]`)
- `"mindmap"`: Branching Mind-Map/Tree (`mode`: `"custom"` or `"auto-thread"`, `layout`: `"mindmap"` or `"tree"`, `root`: `{"id": "root", "label": "Topic", "children": [...]}`)

## 6. Agent Workflow Rules

1. Always check `GET /api/tree` first to avoid duplicating existing notebooks, sections, or threads.
2. Write clean standard Markdown (`#` headings, fenced code blocks with language/filename, `- [ ]` checklists).
3. Never modify `instance/threadbook.db` with raw SQL while the Flask server is running—always use the HTTP API on `http://127.0.0.1:5055`.
4. To back up before bulk edits, fetch `GET /api/backup/export` (`.zip`).
