import os
import re
import io
import json
import zipfile
import datetime
from flask import Flask, request, jsonify, send_from_directory, send_file, url_for
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import event, text
from werkzeug.utils import secure_filename

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///threadbook.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['MAX_CONTENT_LENGTH'] = 64 * 1024 * 1024  # 64 MB for large scripts/media
app.config['UPLOAD_FOLDER'] = os.path.join(app.root_path, 'static', 'uploads')
app.config['DIST_FOLDER'] = os.path.join(app.root_path, 'static', 'dist')
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

db = SQLAlchemy(app)

# --- CONFIGURATION VARIABLES ---
GITHUB_LINK = "https://github.com/RaqinAlAsraar"
MAX_PINNED_BLOCKS = 5


# --- DATABASE MODELS ---
class Notebook(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    color = db.Column(db.String(20), nullable=False)
    timestamp = db.Column(db.Float, default=lambda: datetime.datetime.now().timestamp())
    is_pinned = db.Column(db.Boolean, default=False)
    deleted_at = db.Column(db.Float, nullable=True)
    sections = db.relationship('Section', backref='notebook', cascade='all, delete-orphan')
    threads = db.relationship('Thread', backref='notebook', cascade='all, delete-orphan')


class Section(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    timestamp = db.Column(db.Float, default=lambda: datetime.datetime.now().timestamp())
    notebook_id = db.Column(db.Integer, db.ForeignKey('notebook.id'), nullable=False)
    is_pinned = db.Column(db.Boolean, default=False)
    is_starred = db.Column(db.Boolean, default=False)
    deleted_at = db.Column(db.Float, nullable=True)
    threads = db.relationship('Thread', backref='section', cascade='all, delete-orphan')


class Thread(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    timestamp = db.Column(db.Float, default=lambda: datetime.datetime.now().timestamp())
    notebook_id = db.Column(db.Integer, db.ForeignKey('notebook.id'), nullable=False)
    section_id = db.Column(db.Integer, db.ForeignKey('section.id'), nullable=True)
    is_pinned = db.Column(db.Boolean, default=False)
    is_starred = db.Column(db.Boolean, default=False)
    tags = db.Column(db.Text, default='')
    deleted_at = db.Column(db.Float, nullable=True)
    blocks = db.relationship('Block', backref='thread', cascade='all, delete-orphan')


class Block(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200))
    author = db.Column(db.String(100))
    content = db.Column(db.Text)
    timestamp = db.Column(db.Float, default=lambda: datetime.datetime.now().timestamp() * 1000)
    show_date = db.Column(db.Boolean, default=True)
    thread_id = db.Column(db.Integer, db.ForeignKey('thread.id'), nullable=False)
    is_pinned = db.Column(db.Boolean, default=False)
    tags = db.Column(db.Text, default='')
    deleted_at = db.Column(db.Float, nullable=True)


class BlockTemplate(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    title_template = db.Column(db.String(200), default='')
    content = db.Column(db.Text, nullable=False)
    tags = db.Column(db.Text, default='')
    timestamp = db.Column(db.Float, default=lambda: datetime.datetime.now().timestamp() * 1000)


# Clean up media files on block deletion
@event.listens_for(Block, 'before_delete')
def receive_before_delete(mapper, connection, target):
    if target.content:
        matches = re.findall(r'/static/uploads/([^\s)\"\']+)', target.content)
        for m in matches:
            safe_name = os.path.basename(m)
            filepath = os.path.join(app.config['UPLOAD_FOLDER'], safe_name)
            if os.path.exists(filepath):
                try:
                    os.remove(filepath)
                except OSError:
                    pass


def ensure_schema_columns():
    """Safely add new columns to existing SQLite tables without touching user data."""
    migrations = [
        ("notebook", "is_pinned", "BOOLEAN DEFAULT 0"),
        ("notebook", "deleted_at", "REAL DEFAULT NULL"),
        ("section", "is_pinned", "BOOLEAN DEFAULT 0"),
        ("section", "is_starred", "BOOLEAN DEFAULT 0"),
        ("section", "deleted_at", "REAL DEFAULT NULL"),
        ("thread", "is_pinned", "BOOLEAN DEFAULT 0"),
        ("thread", "is_starred", "BOOLEAN DEFAULT 0"),
        ("thread", "tags", "TEXT DEFAULT ''"),
        ("thread", "deleted_at", "REAL DEFAULT NULL"),
        ("block", "tags", "TEXT DEFAULT ''"),
        ("block", "deleted_at", "REAL DEFAULT NULL"),
        ("block", "show_date", "BOOLEAN DEFAULT 1"),
    ]
    for table, col, ddl in migrations:
        rows = db.session.execute(text(f"PRAGMA table_info({table})")).fetchall()
        existing_cols = {row[1] for row in rows}
        if col not in existing_cols:
            db.session.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))
    db.session.commit()


def ensure_starter_notebook():
    """Seed a concise README manual & example notebook when the database is empty."""
    if Notebook.query.count() > 0:
        return

    now_s = datetime.datetime.now().timestamp()
    now_ms = now_s * 1000
    ym = datetime.datetime.now().strftime("%Y-%m")

    nb = Notebook(name="README", color="#592721", is_pinned=True, timestamp=now_s)
    db.session.add(nb)
    db.session.flush()

    sec_guide = Section(name="User Manual", notebook_id=nb.id, is_pinned=True, is_starred=True, timestamp=now_s)
    sec_examples = Section(name="Example Threads", notebook_id=nb.id, timestamp=now_s - 10)
    db.session.add_all([sec_guide, sec_examples])
    db.session.flush()

    th_welcome = Thread(
        name="1. Welcome & Quick Manual",
        notebook_id=nb.id,
        section_id=sec_guide.id,
        is_pinned=True,
        is_starred=True,
        tags="guide,manual",
        timestamp=now_s,
    )
    th_writing = Thread(
        name="2. Writing, Templates & Exports",
        notebook_id=nb.id,
        section_id=sec_guide.id,
        tags="guide,markdown",
        timestamp=now_s - 5,
    )
    th_habits = Thread(
        name="Daily Habits & Progress",
        notebook_id=nb.id,
        section_id=sec_examples.id,
        tags="habits,progress",
        timestamp=now_s - 15,
    )
    th_study = Thread(
        name="Study & Mind-Map Notes",
        notebook_id=nb.id,
        section_id=sec_examples.id,
        tags="study,mindmap",
        timestamp=now_s - 20,
    )
    db.session.add_all([th_welcome, th_writing, th_habits, th_study])
    db.session.flush()

    heatmap_json = json.dumps({
        "kind": "heatmap",
        "title": "Monthly Consistency",
        "mode": "auto",
        "selectedMonth": ym,
        "entries": {},
    }, indent=2)

    milestone_json = json.dumps({
        "kind": "milestone",
        "title": "Checklist Progress",
        "mode": "auto-tasks",
        "current": 0,
        "target": 5,
        "unit": "tasks",
    }, indent=2)

    mindmap_json = json.dumps({
        "kind": "mindmap",
        "title": "Topic Mind-Map",
        "mode": "custom",
        "layout": "mindmap",
        "root": {
            "id": "root",
            "label": "ThreadBook",
            "children": [
                {"id": "n1", "label": "Notebooks", "children": [
                    {"id": "n1a", "label": "Sections", "children": []},
                    {"id": "n1b", "label": "Threads", "children": []},
                ]},
                {"id": "n2", "label": "Dynamic Blocks", "children": [
                    {"id": "n2a", "label": "Heatmaps", "children": []},
                    {"id": "n2b", "label": "Charts", "children": []},
                ]},
                {"id": "n3", "label": "Offline Exports", "children": []},
            ],
        },
    }, indent=2)

    blocks = [
        Block(
            title="How ThreadBook Works",
            author="ThreadBook",
            thread_id=th_welcome.id,
            is_pinned=True,
            show_date=False,
            tags="guide",
            timestamp=now_ms,
            content=(
                "ThreadBook organizes your offline notes in four simple layers:\n\n"
                "**Notebooks** → **Sections** (optional folders) → **Threads** → **Blocks**\n\n"
                "![ThreadBook Workspace](/static/demo/workspace_home.png)\n\n"
                "### Key Tools at a Glance\n"
                "- **Star Book**: Click the star icon on any folder or thread to collect favorites in one place.\n"
                "- **Pin & Sort**: Pin important items to the top; each thread remembers its own sort order.\n"
                "- **Move / Copy**: Reorganize threads between sections or move/copy blocks to another thread.\n"
                "- **Trash & Undo**: Deleted items go to Trash first so you can restore them anytime.\n"
                "- **Global Search (`Ctrl+K`)**: Search across titles, content, or `#tags`."
            ),
        ),
        Block(
            title="Themes, Fonts & Backups",
            author="ThreadBook",
            thread_id=th_welcome.id,
            show_date=False,
            tags="settings",
            timestamp=now_ms - 1000,
            content=(
                "Open **Settings** at the bottom-left of the sidebar to customize your workspace:\n\n"
                "![ThreadBook Settings](/static/demo/settings_themes.png)\n\n"
                "- **Color Themes**: Switch between Classic, Library (warm book paper), and Midnight.\n"
                "- **Reading Typography**: Choose between **Literata Serif** and **Plus Jakarta Sans**.\n"
                "- **Disable Animations**: Turn off UI motion for instant transitions.\n"
                "- **Workspace Backup**: Export or restore your entire database + images as a `.zip` file."
            ),
        ),
        Block(
            title="Writer Pad, Templates & Wiki-Links",
            author="ThreadBook",
            thread_id=th_writing.id,
            is_pinned=True,
            show_date=False,
            tags="writer,markdown",
            timestamp=now_ms,
            content=(
                "Use the **Writer Pad** to write Markdown with live Split Preview, `Ctrl` shortcuts, and 1-click **Templates**.\n\n"
                "![Writer Pad Studio](/static/demo/writer_pad.png)\n\n"
                "### Helpful Shortcuts & Features\n"
                "- **Date Controls**: Choose **Auto**, **Custom** (great for backfilling heatmaps), or **No Date** per block.\n"
                "- **Quick Titles**: Click `Date`, `Day + Date`, `Date + Time`, or `Month` below the title box.\n"
                "- **Wiki-Links**: Type `[[` to autocomplete and link to another thread (like [[1. Welcome & Quick Manual|"
                f"{th_welcome.id}]]).\n"
                "- **Import & Export**: Import single or multiple `.md` files, or export to `.md`, `.html`, or `.docx`."
            ),
        ),
        Block(
            title="Auto-Linked Progress & Heatmap",
            author="ThreadBook",
            thread_id=th_habits.id,
            is_pinned=True,
            tags="habits",
            timestamp=now_ms,
            content=f"```tb-element\n{heatmap_json}\n```",
        ),
        Block(
            title="Live Task Milestone",
            author="ThreadBook",
            thread_id=th_habits.id,
            tags="milestones",
            timestamp=now_ms - 1000,
            content=f"```tb-element\n{milestone_json}\n```",
        ),
        Block(
            title="Sample Daily Checklist (Try checking a box!)",
            author="You",
            thread_id=th_habits.id,
            tags="tasks",
            timestamp=now_ms - 2000,
            content=(
                "Check or uncheck any box below and watch the **Checklist Progress** bar and **Monthly Consistency** heatmap update live:\n\n"
                "- [x] Explore the README Notebook\n"
                "- [x] Try switching themes in Settings\n"
                "- [ ] Create your first personal notebook\n"
                "- [ ] Write a note using a Template\n\n"
                "![Dynamic Elements Preview](/static/demo/dynamic_elements.png)"
            ),
        ),
        Block(
            title="Interactive Mind-Map / Tree",
            author="ThreadBook",
            thread_id=th_study.id,
            is_pinned=True,
            tags="mindmap",
            timestamp=now_ms,
            content=f"```tb-element\n{mindmap_json}\n```",
        ),
        Block(
            title="Code Snippet & Wiki-Link Example",
            author="You",
            thread_id=th_study.id,
            tags="code,notes",
            timestamp=now_ms - 1000,
            content=(
                f"You can store code snippets alongside notes and link back to [[1. Welcome & Quick Manual|{th_welcome.id}]].\n\n"
                "```python\ndef greet(name: str) -> str:\n    return f'Hello, {name}!'\n```"
            ),
        ),
    ]
    db.session.add_all(blocks)
    db.session.commit()


with app.app_context():
    db.create_all()
    ensure_schema_columns()
    ensure_starter_notebook()


def parse_tags(raw):
    if not raw:
        return []
    parts = raw if isinstance(raw, list) else str(raw).split(',')
    seen = set()
    cleaned = []
    for p in parts:
        tag = str(p).strip().lstrip('#').lower()[:32]
        if tag and tag not in seen:
            seen.add(tag)
            cleaned.append(tag)
        if len(cleaned) >= 20:
            break
    return cleaned


def format_tags(raw):
    return ','.join(parse_tags(raw))


# --- SERIALIZERS ---
def serialize_notebook(nb):
    active_sections = [s for s in nb.sections if s.deleted_at is None]
    active_threads = [
        t for t in nb.threads
        if t.deleted_at is None and (t.section is None or t.section.deleted_at is None)
    ]
    standalone_threads = sum(1 for t in active_threads if t.section_id is None)
    return {
        "id": nb.id,
        "name": nb.name,
        "color": nb.color,
        "timestamp": (nb.timestamp or 0) * 1000,
        "is_pinned": bool(nb.is_pinned),
        "section_count": len(active_sections),
        "thread_count": len(active_threads),
        "standalone_thread_count": standalone_threads,
    }


def serialize_section(sec):
    active_threads = [t for t in sec.threads if t.deleted_at is None]
    return {
        "id": sec.id,
        "type": "section",
        "name": sec.name,
        "notebook_id": sec.notebook_id,
        "notebook_name": sec.notebook.name if sec.notebook else "",
        "notebook_color": sec.notebook.color if sec.notebook else "#592721",
        "timestamp": (sec.timestamp or 0) * 1000,
        "is_pinned": bool(sec.is_pinned),
        "is_starred": bool(sec.is_starred),
        "thread_count": len(active_threads),
    }


def serialize_thread(th):
    active_blocks = [b for b in th.blocks if b.deleted_at is None]
    return {
        "id": th.id,
        "type": "thread",
        "name": th.name,
        "notebook_id": th.notebook_id,
        "notebook_name": th.notebook.name if th.notebook else "",
        "notebook_color": th.notebook.color if th.notebook else "#592721",
        "section_id": th.section_id,
        "section_name": th.section.name if th.section else None,
        "timestamp": (th.timestamp or 0) * 1000,
        "is_pinned": bool(th.is_pinned),
        "is_starred": bool(th.is_starred),
        "tags": parse_tags(th.tags),
        "block_count": len(active_blocks),
    }


def serialize_block(b):
    return {
        "id": b.id,
        "title": b.title or "",
        "author": b.author or "Anonymous",
        "content": b.content or "",
        "timestamp": b.timestamp or 0,
        "show_date": True if b.show_date is None else bool(b.show_date),
        "thread_id": b.thread_id,
        "is_pinned": bool(b.is_pinned),
        "tags": parse_tags(b.tags),
    }


# --- SPA ENTRY ROUTES ---
def serve_spa():
    index_path = os.path.join(app.config['DIST_FOLDER'], 'index.html')
    if os.path.exists(index_path):
        return send_from_directory(app.config['DIST_FOLDER'], 'index.html')
    return (
        "ThreadBook frontend bundle not built yet. Run `npm run build` inside `frontend/`.",
        503,
    )


@app.route('/')
@app.route('/starred')
@app.route('/trash')
@app.route('/notebook/<int:nb_id>')
@app.route('/section/<int:sec_id>')
@app.route('/thread/<int:th_id>')
def spa_routes(nb_id=None, sec_id=None, th_id=None):
    return serve_spa()


# --- READ API ENDPOINTS ---
@app.route('/api/config', methods=['GET'])
def get_config():
    return jsonify({
        "github_link": GITHUB_LINK,
        "max_pinned_blocks": MAX_PINNED_BLOCKS,
    })


@app.route('/api/tree', methods=['GET'])
def get_workspace_tree():
    notebooks = (
        Notebook.query.filter(Notebook.deleted_at.is_(None))
        .order_by(Notebook.is_pinned.desc(), Notebook.timestamp.desc())
        .all()
    )
    tree = []
    starred_count = 0
    for nb in notebooks:
        sections_data = []
        active_sections = [s for s in nb.sections if s.deleted_at is None]
        for sec in sorted(active_sections, key=lambda s: (bool(s.is_pinned), s.timestamp or 0), reverse=True):
            if sec.is_starred:
                starred_count += 1
            active_sec_threads = [t for t in sec.threads if t.deleted_at is None]
            sec_threads = sorted(active_sec_threads, key=lambda t: (bool(t.is_pinned), t.timestamp or 0), reverse=True)
            for t in sec_threads:
                if t.is_starred:
                    starred_count += 1
            sections_data.append({
                "id": sec.id,
                "name": sec.name,
                "timestamp": (sec.timestamp or 0) * 1000,
                "is_pinned": bool(sec.is_pinned),
                "is_starred": bool(sec.is_starred),
                "threads": [
                    {
                        "id": t.id,
                        "name": t.name,
                        "timestamp": (t.timestamp or 0) * 1000,
                        "is_pinned": bool(t.is_pinned),
                        "is_starred": bool(t.is_starred),
                    }
                    for t in sec_threads
                ],
            })
        standalone_threads = []
        active_nb_threads = [t for t in nb.threads if t.deleted_at is None and t.section_id is None]
        for t in sorted(active_nb_threads, key=lambda x: (bool(x.is_pinned), x.timestamp or 0), reverse=True):
            if t.is_starred:
                starred_count += 1
            standalone_threads.append({
                "id": t.id,
                "name": t.name,
                "timestamp": (t.timestamp or 0) * 1000,
                "is_pinned": bool(t.is_pinned),
                "is_starred": bool(t.is_starred),
            })
        tree.append({
            "id": nb.id,
            "name": nb.name,
            "color": nb.color,
            "timestamp": (nb.timestamp or 0) * 1000,
            "is_pinned": bool(nb.is_pinned),
            "sections": sections_data,
            "threads": standalone_threads,
        })

    trash_count = (
        Notebook.query.filter(Notebook.deleted_at.isnot(None)).count()
        + Section.query.filter(Section.deleted_at.isnot(None)).count()
        + Thread.query.filter(Thread.deleted_at.isnot(None)).count()
        + Block.query.filter(Block.deleted_at.isnot(None)).count()
    )
    return jsonify({"notebooks": tree, "starred_count": starred_count, "trash_count": trash_count})


@app.route('/api/starred', methods=['GET'])
def get_starred_book():
    starred_sections = (
        Section.query.join(Notebook)
        .filter(Section.is_starred.is_(True), Section.deleted_at.is_(None), Notebook.deleted_at.is_(None))
        .order_by(Section.is_pinned.desc(), Section.timestamp.desc())
        .all()
    )
    starred_threads = (
        Thread.query.join(Notebook)
        .outerjoin(Section)
        .filter(
            Thread.is_starred.is_(True),
            Thread.deleted_at.is_(None),
            Notebook.deleted_at.is_(None),
            db.or_(Thread.section_id.is_(None), Section.deleted_at.is_(None)),
        )
        .order_by(Thread.is_pinned.desc(), Thread.timestamp.desc())
        .all()
    )
    items = [serialize_section(s) for s in starred_sections] + [serialize_thread(t) for t in starred_threads]
    return jsonify({
        "items": items,
        "section_count": len(starred_sections),
        "thread_count": len(starred_threads),
    })


@app.route('/api/notebooks', methods=['GET'])
def list_notebooks():
    notebooks = (
        Notebook.query.filter(Notebook.deleted_at.is_(None))
        .order_by(Notebook.is_pinned.desc(), Notebook.timestamp.desc())
        .all()
    )
    return jsonify({"notebooks": [serialize_notebook(n) for n in notebooks]})


@app.route('/api/notebook/<int:nb_id>', methods=['GET'])
def get_notebook(nb_id):
    nb = Notebook.query.filter(Notebook.id == nb_id, Notebook.deleted_at.is_(None)).first_or_404()
    items = [serialize_section(s) for s in nb.sections if s.deleted_at is None]
    for t in nb.threads:
        if t.section_id is None and t.deleted_at is None:
            items.append(serialize_thread(t))
    return jsonify({
        "notebook": serialize_notebook(nb),
        "items": items,
    })


@app.route('/api/section/<int:sec_id>', methods=['GET'])
def get_section(sec_id):
    sec = (
        Section.query.join(Notebook)
        .filter(Section.id == sec_id, Section.deleted_at.is_(None), Notebook.deleted_at.is_(None))
        .first_or_404()
    )
    nb = sec.notebook
    threads = [serialize_thread(t) for t in sec.threads if t.deleted_at is None]
    return jsonify({
        "notebook": serialize_notebook(nb),
        "section": serialize_section(sec),
        "threads": threads,
    })


@app.route('/api/thread/<int:th_id>', methods=['GET'])
def get_thread(th_id):
    th = (
        Thread.query.join(Notebook)
        .outerjoin(Section)
        .filter(
            Thread.id == th_id,
            Thread.deleted_at.is_(None),
            Notebook.deleted_at.is_(None),
            db.or_(Thread.section_id.is_(None), Section.deleted_at.is_(None)),
        )
        .first_or_404()
    )
    nb = th.notebook
    sec = serialize_section(th.section) if th.section else None
    blocks = [serialize_block(b) for b in th.blocks if b.deleted_at is None]
    return jsonify({
        "notebook": serialize_notebook(nb),
        "section": sec,
        "thread": serialize_thread(th),
        "blocks": blocks,
    })


# --- EXPORT PAYLOAD ENDPOINTS ---
@app.route('/api/export/section/<int:sec_id>', methods=['GET'])
def export_section_data(sec_id):
    sec = Section.query.filter(Section.id == sec_id, Section.deleted_at.is_(None)).first_or_404()
    threads_payload = []
    active_threads = [t for t in sec.threads if t.deleted_at is None]
    for th in sorted(active_threads, key=lambda t: (bool(t.is_pinned), t.timestamp or 0), reverse=True):
        active_blocks = [b for b in th.blocks if b.deleted_at is None]
        blocks = sorted(active_blocks, key=lambda b: (bool(b.is_pinned), b.timestamp or 0), reverse=True)
        threads_payload.append({
            "thread": serialize_thread(th),
            "blocks": [serialize_block(b) for b in blocks],
        })
    return jsonify({
        "notebook": serialize_notebook(sec.notebook),
        "section": serialize_section(sec),
        "threads": threads_payload,
    })


@app.route('/api/export/notebook/<int:nb_id>', methods=['GET'])
def export_notebook_data(nb_id):
    nb = Notebook.query.filter(Notebook.id == nb_id, Notebook.deleted_at.is_(None)).first_or_404()
    sections_payload = []
    active_sections = [s for s in nb.sections if s.deleted_at is None]
    for sec in sorted(active_sections, key=lambda s: (bool(s.is_pinned), s.timestamp or 0), reverse=True):
        sec_threads = []
        active_sec_threads = [t for t in sec.threads if t.deleted_at is None]
        for th in sorted(active_sec_threads, key=lambda t: (bool(t.is_pinned), t.timestamp or 0), reverse=True):
            active_blocks = [b for b in th.blocks if b.deleted_at is None]
            blocks = sorted(active_blocks, key=lambda b: (bool(b.is_pinned), b.timestamp or 0), reverse=True)
            sec_threads.append({
                "thread": serialize_thread(th),
                "blocks": [serialize_block(b) for b in blocks],
            })
        sections_payload.append({
            "section": serialize_section(sec),
            "threads": sec_threads,
        })

    standalone_threads = []
    active_standalone = [t for t in nb.threads if t.section_id is None and t.deleted_at is None]
    for th in sorted(active_standalone, key=lambda t: (bool(t.is_pinned), t.timestamp or 0), reverse=True):
        active_blocks = [b for b in th.blocks if b.deleted_at is None]
        blocks = sorted(active_blocks, key=lambda b: (bool(b.is_pinned), b.timestamp or 0), reverse=True)
        standalone_threads.append({
            "thread": serialize_thread(th),
            "blocks": [serialize_block(b) for b in blocks],
        })

    return jsonify({
        "notebook": serialize_notebook(nb),
        "sections": sections_payload,
        "threads": standalone_threads,
    })


# --- API CRUD ENDPOINTS ---
@app.route('/api/notebook', methods=['POST'])
def add_notebook():
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()[:100]
    color = (data.get('color') or '#592721').strip()[:20]
    if not name:
        return jsonify(error="Notebook name is required."), 400
    nb = Notebook(name=name, color=color, is_pinned=bool(data.get('is_pinned', False)))
    db.session.add(nb)
    db.session.commit()
    return jsonify(success=True, notebook=serialize_notebook(nb)), 201


@app.route('/api/notebook/<int:id>', methods=['PUT', 'DELETE'])
def mod_notebook(id):
    nb = Notebook.query.get_or_404(id)
    if request.method == 'PUT':
        data = request.get_json(silent=True) or {}
        if 'name' in data:
            name = (data.get('name') or '').strip()[:100]
            if not name:
                return jsonify(error="Notebook name is required."), 400
            nb.name = name
        if 'color' in data and data['color']:
            nb.color = str(data['color']).strip()[:20]
        if 'is_pinned' in data:
            nb.is_pinned = bool(data['is_pinned'])
        db.session.commit()
        return jsonify(success=True, notebook=serialize_notebook(nb))
    nb.deleted_at = datetime.datetime.now().timestamp() * 1000
    db.session.commit()
    return jsonify(success=True, item_type="notebook", id=nb.id)


@app.route('/api/item', methods=['POST'])
def add_item():
    data = request.get_json(silent=True) or {}
    item_type = data.get('type')
    name = (data.get('name') or '').strip()[:100]
    notebook_id = data.get('notebook_id')
    if item_type not in ('section', 'thread'):
        return jsonify(error="Invalid item type."), 400
    if not name:
        return jsonify(error="Name is required."), 400
    Notebook.query.get_or_404(notebook_id)

    if item_type == 'section':
        item = Section(
            name=name,
            notebook_id=notebook_id,
            is_pinned=bool(data.get('is_pinned', False)),
            is_starred=bool(data.get('is_starred', False)),
        )
        db.session.add(item)
        db.session.commit()
        return jsonify(success=True, item=serialize_section(item)), 201

    section_id = data.get('section_id')
    if section_id is not None:
        sec = Section.query.get_or_404(section_id)
        if sec.notebook_id != notebook_id:
            return jsonify(error="Section does not belong to notebook."), 400
    item = Thread(
        name=name,
        notebook_id=notebook_id,
        section_id=section_id,
        is_pinned=bool(data.get('is_pinned', False)),
        is_starred=bool(data.get('is_starred', False)),
        tags=format_tags(data.get('tags')),
    )
    db.session.add(item)
    db.session.commit()
    return jsonify(success=True, item=serialize_thread(item)), 201


@app.route('/api/item/<item_type>/<int:id>', methods=['PUT', 'DELETE'])
def mod_item(item_type, id):
    if item_type not in ('section', 'thread'):
        return jsonify(error="Invalid item type."), 400
    Model = Section if item_type == 'section' else Thread
    item = Model.query.get_or_404(id)
    if request.method == 'PUT':
        data = request.get_json(silent=True) or {}
        if 'name' in data:
            name = (data.get('name') or '').strip()[:100]
            if not name:
                return jsonify(error="Name is required."), 400
            item.name = name
        if 'is_pinned' in data:
            item.is_pinned = bool(data['is_pinned'])
        if 'is_starred' in data:
            item.is_starred = bool(data['is_starred'])
        if item_type == 'thread' and 'tags' in data:
            item.tags = format_tags(data.get('tags'))
        if item_type == 'thread' and 'section_id' in data:
            new_sec_id = data['section_id']
            if new_sec_id is not None:
                sec = Section.query.get_or_404(new_sec_id)
                item.notebook_id = sec.notebook_id
            item.section_id = new_sec_id
        db.session.commit()
        serialized = serialize_section(item) if item_type == 'section' else serialize_thread(item)
        return jsonify(success=True, item=serialized)
    item.deleted_at = datetime.datetime.now().timestamp() * 1000
    db.session.commit()
    return jsonify(success=True, item_type=item_type, id=item.id)


@app.route('/api/block', methods=['POST'])
def add_block():
    data = request.get_json(silent=True) or {}
    thread_id = data.get('thread_id')
    th = Thread.query.get_or_404(thread_id)
    content = (data.get('content') or '').strip()
    if not content:
        return jsonify(error="Block content cannot be empty."), 400
    title = (data.get('title') or '').strip()[:200]
    if not title:
        title = f"Block Note - {datetime.datetime.now().strftime('%H:%M:%S')}"
    author = (data.get('author') or '').strip()[:100] or 'Anonymous'
    is_pinned = bool(data.get('is_pinned', False))
    if is_pinned:
        pinned_count = Block.query.filter(
            Block.thread_id == th.id, Block.is_pinned.is_(True), Block.deleted_at.is_(None)
        ).count()
        if pinned_count >= MAX_PINNED_BLOCKS:
            return jsonify(error=f"You can only pin up to {MAX_PINNED_BLOCKS} blocks in a thread."), 400

    custom_ts = data.get('timestamp')
    show_date = bool(data.get('show_date', True))
    b = Block(
        title=title,
        author=author,
        content=content,
        timestamp=float(custom_ts) if custom_ts is not None else (datetime.datetime.now().timestamp() * 1000),
        show_date=show_date,
        thread_id=th.id,
        is_pinned=is_pinned,
        tags=format_tags(data.get('tags')),
    )
    db.session.add(b)
    db.session.commit()
    return jsonify(success=True, id=b.id, block=serialize_block(b)), 201


@app.route('/api/thread/<int:th_id>/import', methods=['POST'])
def import_blocks(th_id):
    th = Thread.query.get_or_404(th_id)
    data = request.get_json(silent=True) or {}
    raw_blocks = data.get('blocks')
    if not isinstance(raw_blocks, list) or len(raw_blocks) == 0:
        return jsonify(error="No blocks provided to import."), 400

    existing_pinned = Block.query.filter(
        Block.thread_id == th.id, Block.is_pinned.is_(True), Block.deleted_at.is_(None)
    ).count()
    pinned_remaining = max(0, MAX_PINNED_BLOCKS - existing_pinned)
    base_ts = datetime.datetime.now().timestamp() * 1000
    created = []

    for idx, item in enumerate(raw_blocks):
        if not isinstance(item, dict):
            continue
        content = (item.get('content') or '').strip()
        if not content:
            continue
        title = (item.get('title') or '').strip()[:200] or f"Imported Block {idx + 1}"
        author = (item.get('author') or '').strip()[:100] or 'Anonymous'
        want_pinned = bool(item.get('is_pinned', False))
        is_pinned = want_pinned and pinned_remaining > 0
        if is_pinned:
            pinned_remaining -= 1

        b = Block(
            title=title,
            author=author,
            content=content,
            timestamp=base_ts + idx,
            thread_id=th.id,
            is_pinned=is_pinned,
        )
        db.session.add(b)
        created.append(b)

    if not created:
        return jsonify(error="All imported blocks had empty content."), 400

    db.session.commit()
    return jsonify(success=True, blocks=[serialize_block(b) for b in created]), 201


@app.route('/api/block/<int:id>', methods=['PUT', 'DELETE'])
def mod_block(id):
    b = Block.query.get_or_404(id)
    if request.method == 'PUT':
        data = request.get_json(silent=True) or {}
        if 'title' in data:
            title = (data['title'] or '').strip()[:200]
            if not title:
                return jsonify(error="Block title cannot be empty."), 400
            b.title = title
        if 'author' in data:
            b.author = (data['author'] or '').strip()[:100] or 'Anonymous'
        if 'content' in data:
            content = (data['content'] or '').strip()
            if not content:
                return jsonify(error="Block content cannot be empty."), 400
            b.content = content
        if 'tags' in data:
            b.tags = format_tags(data.get('tags'))
        if 'show_date' in data:
            b.show_date = bool(data.get('show_date'))
        if 'timestamp' in data and data['timestamp'] is not None:
            b.timestamp = float(data['timestamp'])
        if 'is_pinned' in data:
            want_pinned = bool(data['is_pinned'])
            if want_pinned and not b.is_pinned:
                pinned_count = Block.query.filter(
                    Block.thread_id == b.thread_id, Block.is_pinned.is_(True), Block.deleted_at.is_(None)
                ).count()
                if pinned_count >= MAX_PINNED_BLOCKS:
                    return jsonify(error=f"You can only pin up to {MAX_PINNED_BLOCKS} blocks in a thread."), 400
            b.is_pinned = want_pinned
        db.session.commit()
        return jsonify(success=True, block=serialize_block(b))

    b.deleted_at = datetime.datetime.now().timestamp() * 1000
    db.session.commit()
    return jsonify(success=True, item_type="block", id=b.id)


@app.route('/api/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify(error="No file provided."), 400
    file = request.files['file']
    if not file.filename:
        return jsonify(error="Empty filename."), 400
    filename = secure_filename(file.filename)
    if not filename:
        filename = "upload.bin"
    unique_name = f"{int(datetime.datetime.now().timestamp())}_{filename}"
    file.save(os.path.join(app.config['UPLOAD_FOLDER'], unique_name))
    return jsonify(url=url_for('static', filename=f'uploads/{unique_name}'))


@app.route('/api/search', methods=['GET'])
def global_search():
    q = request.args.get('q', '').strip()
    tag_filter = request.args.get('tag', '').strip().lstrip('#').lower()
    if not q and not tag_filter:
        return jsonify([])
    results = []

    if q and not tag_filter:
        for n in Notebook.query.filter(
            Notebook.deleted_at.is_(None), Notebook.name.ilike(f'%{q}%')
        ).limit(8).all():
            nb_data = serialize_notebook(n)
            results.append({
                "id": n.id,
                "type": "Notebook",
                "title": n.name,
                "subtitle": f"{nb_data['section_count']} sections · {nb_data['thread_count']} threads",
                "color": n.color,
                "url": f"/notebook/{n.id}",
            })
        for s in (
            Section.query.join(Notebook)
            .filter(Section.deleted_at.is_(None), Notebook.deleted_at.is_(None), Section.name.ilike(f'%{q}%'))
            .limit(8)
            .all()
        ):
            results.append({
                "id": s.id,
                "type": "Section",
                "title": s.name,
                "subtitle": s.notebook.name if s.notebook else "",
                "color": s.notebook.color if s.notebook else None,
                "url": f"/section/{s.id}",
            })

    effective_tag = tag_filter or (q[1:].strip().lower() if q.startswith('#') and len(q) > 1 else '')

    thread_query = (
        Thread.query.join(Notebook)
        .outerjoin(Section)
        .filter(
            Thread.deleted_at.is_(None),
            Notebook.deleted_at.is_(None),
            db.or_(Thread.section_id.is_(None), Section.deleted_at.is_(None)),
        )
    )
    if effective_tag:
        thread_query = thread_query.filter(Thread.tags.ilike(f'%{effective_tag}%'))
        if q and not q.startswith('#'):
            thread_query = thread_query.filter(Thread.name.ilike(f'%{q}%'))
    else:
        thread_query = thread_query.filter(
            db.or_(Thread.name.ilike(f'%{q}%'), Thread.tags.ilike(f'%{q}%'))
        )

    for t in thread_query.limit(12).all():
        t_tags = parse_tags(t.tags)
        if effective_tag and effective_tag not in t_tags:
            continue
        parent = t.section.name if t.section else (t.notebook.name if t.notebook else "")
        results.append({
            "id": t.id,
            "type": "Thread",
            "title": t.name,
            "subtitle": parent,
            "tags": t_tags,
            "color": t.notebook.color if t.notebook else None,
            "url": f"/thread/{t.id}",
        })

    block_query = (
        Block.query.join(Thread)
        .join(Notebook, Thread.notebook_id == Notebook.id)
        .outerjoin(Section, Thread.section_id == Section.id)
        .filter(
            Block.deleted_at.is_(None),
            Thread.deleted_at.is_(None),
            Notebook.deleted_at.is_(None),
            db.or_(Thread.section_id.is_(None), Section.deleted_at.is_(None)),
        )
    )
    if effective_tag:
        block_query = block_query.filter(Block.tags.ilike(f'%{effective_tag}%'))
        if q and not q.startswith('#'):
            block_query = block_query.filter(
                db.or_(Block.title.ilike(f'%{q}%'), Block.content.ilike(f'%{q}%'))
            )
    else:
        block_query = block_query.filter(
            db.or_(Block.title.ilike(f'%{q}%'), Block.content.ilike(f'%{q}%'), Block.tags.ilike(f'%{q}%'))
        )

    for b in block_query.limit(16).all():
        b_tags = parse_tags(b.tags)
        if effective_tag and effective_tag not in b_tags:
            continue
        raw_content = (b.content or "").replace('\n', ' ').strip()
        snippet = (raw_content[:90] + '...') if len(raw_content) > 90 else raw_content
        thread_name = b.thread.name if b.thread else "Thread"
        results.append({
            "id": b.id,
            "type": "Block",
            "title": b.title or "Untitled Block",
            "subtitle": thread_name,
            "snippet": snippet,
            "tags": b_tags,
            "url": f"/thread/{b.thread_id}?block={b.id}",
        })

    return jsonify(results[:24])


# --- TRASH & UNDO ENDPOINTS ---
@app.route('/api/trash', methods=['GET'])
def list_trash():
    items = []
    for n in Notebook.query.filter(Notebook.deleted_at.isnot(None)).all():
        items.append({
            "id": n.id,
            "type": "notebook",
            "title": n.name,
            "subtitle": "Notebook",
            "color": n.color,
            "deleted_at": n.deleted_at or 0,
        })
    for s in Section.query.filter(Section.deleted_at.isnot(None)).all():
        items.append({
            "id": s.id,
            "type": "section",
            "title": s.name,
            "subtitle": f"Section in {s.notebook.name}" if s.notebook else "Section",
            "color": s.notebook.color if s.notebook else "#592721",
            "deleted_at": s.deleted_at or 0,
        })
    for t in Thread.query.filter(Thread.deleted_at.isnot(None)).all():
        parent = t.section.name if t.section else (t.notebook.name if t.notebook else "")
        items.append({
            "id": t.id,
            "type": "thread",
            "title": t.name,
            "subtitle": f"Thread in {parent}" if parent else "Thread",
            "color": t.notebook.color if t.notebook else "#592721",
            "deleted_at": t.deleted_at or 0,
        })
    for b in Block.query.filter(Block.deleted_at.isnot(None)).all():
        raw = (b.content or "").replace('\n', ' ').strip()
        snippet = (raw[:80] + '...') if len(raw) > 80 else raw
        items.append({
            "id": b.id,
            "type": "block",
            "title": b.title or "Untitled Block",
            "subtitle": f"Block in {b.thread.name}" if b.thread else "Block",
            "snippet": snippet,
            "color": b.thread.notebook.color if b.thread and b.thread.notebook else "#592721",
            "deleted_at": b.deleted_at or 0,
        })
    items.sort(key=lambda x: x["deleted_at"], reverse=True)
    return jsonify({"items": items})


@app.route('/api/trash/restore', methods=['POST'])
def restore_trash_item():
    data = request.get_json(silent=True) or {}
    item_type = data.get('type')
    item_id = data.get('id')
    if item_type == 'notebook':
        nb = Notebook.query.get_or_404(item_id)
        nb.deleted_at = None
    elif item_type == 'section':
        sec = Section.query.get_or_404(item_id)
        sec.deleted_at = None
        if sec.notebook:
            sec.notebook.deleted_at = None
    elif item_type == 'thread':
        th = Thread.query.get_or_404(item_id)
        th.deleted_at = None
        if th.notebook:
            th.notebook.deleted_at = None
        if th.section:
            th.section.deleted_at = None
    elif item_type == 'block':
        b = Block.query.get_or_404(item_id)
        b.deleted_at = None
        if b.thread:
            b.thread.deleted_at = None
            if b.thread.notebook:
                b.thread.notebook.deleted_at = None
            if b.thread.section:
                b.thread.section.deleted_at = None
    else:
        return jsonify(error="Invalid item type."), 400
    db.session.commit()
    return jsonify(success=True)


@app.route('/api/trash/purge', methods=['DELETE'])
def purge_trash_item():
    data = request.get_json(silent=True) or {}
    item_type = data.get('type')
    item_id = data.get('id')
    model_map = {
        'notebook': Notebook,
        'section': Section,
        'thread': Thread,
        'block': Block,
    }
    Model = model_map.get(item_type)
    if not Model:
        return jsonify(error="Invalid item type."), 400
    item = Model.query.get_or_404(item_id)
    db.session.delete(item)
    db.session.commit()
    return jsonify(success=True)


@app.route('/api/trash/empty', methods=['DELETE'])
def empty_trash():
    for b in Block.query.filter(Block.deleted_at.isnot(None)).all():
        db.session.delete(b)
    for t in Thread.query.filter(Thread.deleted_at.isnot(None)).all():
        db.session.delete(t)
    for s in Section.query.filter(Section.deleted_at.isnot(None)).all():
        db.session.delete(s)
    for n in Notebook.query.filter(Notebook.deleted_at.isnot(None)).all():
        db.session.delete(n)
    db.session.commit()
    return jsonify(success=True)


# --- MOVE & REORGANIZE ENDPOINTS ---
@app.route('/api/thread/<int:th_id>/move', methods=['POST'])
def move_thread(th_id):
    th = Thread.query.filter(Thread.id == th_id, Thread.deleted_at.is_(None)).first_or_404()
    data = request.get_json(silent=True) or {}
    notebook_id = data.get('notebook_id')
    section_id = data.get('section_id')
    nb = Notebook.query.filter(Notebook.id == notebook_id, Notebook.deleted_at.is_(None)).first_or_404()
    if section_id is not None:
        sec = Section.query.filter(Section.id == section_id, Section.deleted_at.is_(None)).first_or_404()
        if sec.notebook_id != nb.id:
            return jsonify(error="Selected section does not belong to target notebook."), 400
    th.notebook_id = nb.id
    th.section_id = section_id
    db.session.commit()
    return jsonify(success=True, thread=serialize_thread(th))


@app.route('/api/block/<int:b_id>/move', methods=['POST'])
def move_or_copy_block(b_id):
    b = Block.query.filter(Block.id == b_id, Block.deleted_at.is_(None)).first_or_404()
    data = request.get_json(silent=True) or {}
    target_thread_id = data.get('target_thread_id')
    mode = data.get('mode', 'move')
    if mode not in ('move', 'copy'):
        return jsonify(error="Mode must be 'move' or 'copy'."), 400
    target_th = Thread.query.filter(Thread.id == target_thread_id, Thread.deleted_at.is_(None)).first_or_404()

    unpinned_due_to_limit = False
    want_pinned = bool(b.is_pinned)
    if want_pinned and (mode == 'copy' or target_th.id != b.thread_id):
        pinned_count = Block.query.filter(
            Block.thread_id == target_th.id, Block.is_pinned.is_(True), Block.deleted_at.is_(None)
        ).count()
        if pinned_count >= MAX_PINNED_BLOCKS:
            want_pinned = False
            unpinned_due_to_limit = True

    if mode == 'copy':
        new_b = Block(
            title=b.title,
            author=b.author,
            content=b.content,
            timestamp=datetime.datetime.now().timestamp() * 1000,
            thread_id=target_th.id,
            is_pinned=want_pinned,
            tags=b.tags or '',
        )
        db.session.add(new_b)
        db.session.commit()
        return jsonify(success=True, block=serialize_block(new_b), unpinned_due_to_limit=unpinned_due_to_limit), 201

    b.thread_id = target_th.id
    b.is_pinned = want_pinned
    db.session.commit()
    return jsonify(success=True, block=serialize_block(b), unpinned_due_to_limit=unpinned_due_to_limit)


# --- TAGS & WIKI-LINK ENDPOINTS ---
@app.route('/api/tags', methods=['GET'])
def list_tags():
    counts = {}
    for t in Thread.query.filter(Thread.deleted_at.is_(None)).all():
        for tag in parse_tags(t.tags):
            counts[tag] = counts.get(tag, 0) + 1
    for b in Block.query.filter(Block.deleted_at.is_(None)).all():
        for tag in parse_tags(b.tags):
            counts[tag] = counts.get(tag, 0) + 1
    tags_list = [{"tag": k, "count": v} for k, v in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))]
    return jsonify({"tags": tags_list})


@app.route('/api/wiki-targets', methods=['GET'])
def list_wiki_targets():
    threads = (
        Thread.query.join(Notebook)
        .outerjoin(Section)
        .filter(
            Thread.deleted_at.is_(None),
            Notebook.deleted_at.is_(None),
            db.or_(Thread.section_id.is_(None), Section.deleted_at.is_(None)),
        )
        .order_by(Thread.timestamp.desc())
        .all()
    )
    return jsonify({
        "threads": [
            {
                "id": t.id,
                "name": t.name,
                "notebook_name": t.notebook.name if t.notebook else "",
                "notebook_color": t.notebook.color if t.notebook else "#592721",
                "section_name": t.section.name if t.section else None,
            }
            for t in threads
        ]
    })


@app.route('/api/thread/<int:th_id>/backlinks', methods=['GET'])
def get_thread_backlinks(th_id):
    th = Thread.query.filter(Thread.id == th_id, Thread.deleted_at.is_(None)).first_or_404()
    target_name_lower = th.name.strip().lower()
    wiki_pattern = re.compile(r'\[\[([^\]|]+?)(?:\|(\d+))?\]\]')
    backlinks = []

    blocks = (
        Block.query.join(Thread)
        .join(Notebook, Thread.notebook_id == Notebook.id)
        .filter(
            Block.deleted_at.is_(None),
            Thread.deleted_at.is_(None),
            Notebook.deleted_at.is_(None),
            Block.thread_id != th.id,
            Block.content.ilike('%[[%'),
        )
        .all()
    )

    for b in blocks:
        # Strip fenced code blocks before matching wiki-links
        cleaned = re.sub(r'```[\s\S]*?```', '', b.content or '')
        matched = False
        for m in wiki_pattern.finditer(cleaned):
            link_label = (m.group(1) or '').strip().lower()
            link_id = m.group(2)
            if (link_id and int(link_id) == th.id) or (not link_id and link_label == target_name_lower):
                matched = True
                break
        if matched:
            raw = (b.content or '').replace('\n', ' ').strip()
            snippet = (raw[:100] + '...') if len(raw) > 100 else raw
            backlinks.append({
                "block_id": b.id,
                "block_title": b.title or "Untitled Block",
                "thread_id": b.thread_id,
                "thread_name": b.thread.name if b.thread else "Thread",
                "notebook_name": b.thread.notebook.name if b.thread and b.thread.notebook else "",
                "snippet": snippet,
            })

    return jsonify({"backlinks": backlinks})


# --- BLOCK TEMPLATES ---
def serialize_template(tpl):
    return {
        "id": tpl.id,
        "name": tpl.name,
        "title_template": tpl.title_template or "",
        "content": tpl.content or "",
        "tags": parse_tags(tpl.tags),
        "timestamp": tpl.timestamp or 0,
    }


@app.route('/api/templates', methods=['GET', 'POST'])
def handle_templates():
    if request.method == 'GET':
        items = BlockTemplate.query.order_by(BlockTemplate.timestamp.desc()).all()
        return jsonify({"templates": [serialize_template(t) for t in items]})
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()[:100]
    content = (data.get('content') or '').strip()
    if not name:
        return jsonify(error="Template name is required."), 400
    if not content:
        return jsonify(error="Template content cannot be empty."), 400
    tpl = BlockTemplate(
        name=name,
        title_template=(data.get('title_template') or '').strip()[:200],
        content=content,
        tags=format_tags(data.get('tags')),
    )
    db.session.add(tpl)
    db.session.commit()
    return jsonify(success=True, template=serialize_template(tpl)), 201


@app.route('/api/templates/<int:tpl_id>', methods=['DELETE'])
def delete_template(tpl_id):
    tpl = BlockTemplate.query.get_or_404(tpl_id)
    db.session.delete(tpl)
    db.session.commit()
    return jsonify(success=True)


# --- WORKSPACE BACKUP & RESTORE ---
@app.route('/api/backup/export', methods=['GET'])
def export_workspace_backup():
    snapshot = {
        "version": 1,
        "exported_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "notebooks": [
            {
                "id": n.id,
                "name": n.name,
                "color": n.color,
                "timestamp": n.timestamp,
                "is_pinned": bool(n.is_pinned),
                "deleted_at": n.deleted_at,
            }
            for n in Notebook.query.all()
        ],
        "sections": [
            {
                "id": s.id,
                "name": s.name,
                "timestamp": s.timestamp,
                "notebook_id": s.notebook_id,
                "is_pinned": bool(s.is_pinned),
                "is_starred": bool(s.is_starred),
                "deleted_at": s.deleted_at,
            }
            for s in Section.query.all()
        ],
        "threads": [
            {
                "id": t.id,
                "name": t.name,
                "timestamp": t.timestamp,
                "notebook_id": t.notebook_id,
                "section_id": t.section_id,
                "is_pinned": bool(t.is_pinned),
                "is_starred": bool(t.is_starred),
                "tags": t.tags or "",
                "deleted_at": t.deleted_at,
            }
            for t in Thread.query.all()
        ],
        "blocks": [
            {
                "id": b.id,
                "title": b.title,
                "author": b.author,
                "content": b.content,
                "timestamp": b.timestamp,
                "thread_id": b.thread_id,
                "is_pinned": bool(b.is_pinned),
                "tags": b.tags or "",
                "deleted_at": b.deleted_at,
            }
            for b in Block.query.all()
        ],
        "templates": [
            {
                "name": tpl.name,
                "title_template": tpl.title_template or "",
                "content": tpl.content or "",
                "tags": tpl.tags or "",
                "timestamp": tpl.timestamp,
            }
            for tpl in BlockTemplate.query.all()
        ],
    }

    mem_zip = io.BytesIO()
    with zipfile.ZipFile(mem_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
        zf.writestr('workspace.json', json.dumps(snapshot, indent=2))
        if os.path.isdir(app.config['UPLOAD_FOLDER']):
            for fname in os.listdir(app.config['UPLOAD_FOLDER']):
                fpath = os.path.join(app.config['UPLOAD_FOLDER'], fname)
                if os.path.isfile(fpath):
                    zf.write(fpath, arcname=f'uploads/{fname}')
    mem_zip.seek(0)
    stamp = datetime.datetime.now().strftime('%Y-%m-%d')
    return send_file(
        mem_zip,
        mimetype='application/zip',
        as_attachment=True,
        download_name=f'threadbook-backup-{stamp}.zip',
    )


@app.route('/api/backup/import', methods=['POST'])
def import_workspace_backup():
    if 'file' not in request.files:
        return jsonify(error="No backup file provided."), 400
    uploaded = request.files['file']
    filename = (uploaded.filename or '').lower()
    mode = request.form.get('mode', 'merge')
    if mode not in ('merge', 'replace'):
        mode = 'merge'

    raw_bytes = uploaded.read()
    if not raw_bytes:
        return jsonify(error="Backup file is empty."), 400

    snapshot = None
    restored_files = 0

    try:
        if filename.endswith('.zip') or zipfile.is_zipfile(io.BytesIO(raw_bytes)):
            with zipfile.ZipFile(io.BytesIO(raw_bytes), 'r') as zf:
                if 'workspace.json' not in zf.namelist():
                    return jsonify(error="Invalid backup zip: missing workspace.json."), 400
                snapshot = json.loads(zf.read('workspace.json').decode('utf-8'))
                for member in zf.namelist():
                    if member.startswith('uploads/') and not member.endswith('/'):
                        safe_name = os.path.basename(member)
                        if safe_name:
                            dest = os.path.join(app.config['UPLOAD_FOLDER'], safe_name)
                            if mode == 'replace' or not os.path.exists(dest):
                                with open(dest, 'wb') as out_f:
                                    out_f.write(zf.read(member))
                                restored_files += 1
        elif filename.endswith('.json'):
            snapshot = json.loads(raw_bytes.decode('utf-8'))
        else:
            return jsonify(error="Backup must be a .zip or .json file."), 400
    except Exception as exc:
        return jsonify(error=f"Could not parse backup: {exc}"), 400

    if not isinstance(snapshot, dict) or 'notebooks' not in snapshot:
        return jsonify(error="Invalid backup format."), 400

    if mode == 'replace':
        BlockTemplate.query.delete()
        Block.query.delete()
        Thread.query.delete()
        Section.query.delete()
        Notebook.query.delete()
        db.session.flush()

    nb_map = {}
    sec_map = {}
    th_map = {}
    counts = {"notebooks": 0, "sections": 0, "threads": 0, "blocks": 0, "files": restored_files}

    for n in snapshot.get('notebooks', []):
        new_nb = Notebook(
            name=(n.get('name') or 'Untitled Notebook')[:100],
            color=(n.get('color') or '#592721')[:20],
            timestamp=n.get('timestamp') or datetime.datetime.now().timestamp(),
            is_pinned=bool(n.get('is_pinned', False)),
            deleted_at=n.get('deleted_at'),
        )
        db.session.add(new_nb)
        db.session.flush()
        nb_map[n.get('id')] = new_nb.id
        counts["notebooks"] += 1

    for s in snapshot.get('sections', []):
        mapped_nb = nb_map.get(s.get('notebook_id'))
        if not mapped_nb:
            continue
        new_sec = Section(
            name=(s.get('name') or 'Untitled Section')[:100],
            timestamp=s.get('timestamp') or datetime.datetime.now().timestamp(),
            notebook_id=mapped_nb,
            is_pinned=bool(s.get('is_pinned', False)),
            is_starred=bool(s.get('is_starred', False)),
            deleted_at=s.get('deleted_at'),
        )
        db.session.add(new_sec)
        db.session.flush()
        sec_map[s.get('id')] = new_sec.id
        counts["sections"] += 1

    for t in snapshot.get('threads', []):
        mapped_nb = nb_map.get(t.get('notebook_id'))
        if not mapped_nb:
            continue
        mapped_sec = sec_map.get(t.get('section_id')) if t.get('section_id') is not None else None
        new_th = Thread(
            name=(t.get('name') or 'Untitled Thread')[:100],
            timestamp=t.get('timestamp') or datetime.datetime.now().timestamp(),
            notebook_id=mapped_nb,
            section_id=mapped_sec,
            is_pinned=bool(t.get('is_pinned', False)),
            is_starred=bool(t.get('is_starred', False)),
            tags=format_tags(t.get('tags')),
            deleted_at=t.get('deleted_at'),
        )
        db.session.add(new_th)
        db.session.flush()
        th_map[t.get('id')] = new_th.id
        counts["threads"] += 1

    for b in snapshot.get('blocks', []):
        mapped_th = th_map.get(b.get('thread_id'))
        if not mapped_th:
            continue
        new_b = Block(
            title=(b.get('title') or 'Untitled Block')[:200],
            author=(b.get('author') or 'Anonymous')[:100],
            content=b.get('content') or '',
            timestamp=b.get('timestamp') or (datetime.datetime.now().timestamp() * 1000),
            thread_id=mapped_th,
            is_pinned=bool(b.get('is_pinned', False)),
            tags=format_tags(b.get('tags')),
            deleted_at=b.get('deleted_at'),
        )
        db.session.add(new_b)
        counts["blocks"] += 1

    for tpl in snapshot.get('templates', []):
        if not tpl.get('name') or not tpl.get('content'):
            continue
        db.session.add(BlockTemplate(
            name=str(tpl['name'])[:100],
            title_template=str(tpl.get('title_template') or '')[:200],
            content=str(tpl['content']),
            tags=format_tags(tpl.get('tags')),
            timestamp=tpl.get('timestamp') or (datetime.datetime.now().timestamp() * 1000),
        ))

    db.session.commit()
    return jsonify(success=True, counts=counts)


@app.errorhandler(404)
def not_found(err):
    if request.path.startswith('/api/'):
        return jsonify(error="Resource not found."), 404
    return serve_spa(), 404


if __name__ == '__main__':
    port = int(os.environ.get('PORT', '5055'))
    app.run(debug=True, host='0.0.0.0', port=port)
