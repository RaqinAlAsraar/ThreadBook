#!/usr/bin/env python3
"""
Cross-platform desktop window launcher for ThreadBook (Linux & Windows).
Auto-bootstraps missing Python dependencies into a local .venv on first launch,
handles errors gracefully, and opens ThreadBook in its own standalone app window.
"""
import importlib.util
import os
import platform
import shutil
import socket
import subprocess
import sys
import threading
import time
import traceback
import urllib.request
import webbrowser

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

REQUIRED_MODULES = ("flask", "flask_sqlalchemy", "werkzeug")


def show_error_popup(title, message):
    """Display a user-friendly error dialog on Linux/Windows without crashing."""
    log_dir = os.path.join(BASE_DIR, "instance")
    os.makedirs(log_dir, exist_ok=True)
    log_path = os.path.join(log_dir, "launcher_error.log")
    try:
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(f"\n--- {time.strftime('%Y-%m-%d %H:%M:%S')} {title} ---\n{message}\n")
    except OSError:
        pass

    sys.stderr.write(f"\n[{title}]\n{message}\n")

    try:
        import tkinter as tk
        from tkinter import messagebox
        root = tk.Tk()
        root.withdraw()
        messagebox.showerror(title, message)
        root.destroy()
        return
    except Exception:
        pass

    if platform.system() == "Linux":
        zenity = shutil.which("zenity")
        if zenity:
            subprocess.run([zenity, "--error", "--title", title, "--text", message], check=False)
            return
        kdialog = shutil.which("kdialog")
        if kdialog:
            subprocess.run([kdialog, "--error", message, "--title", title], check=False)
            return


def venv_python_path(venv_dir):
    if platform.system() == "Windows":
        return os.path.join(venv_dir, "Scripts", "python.exe")
    return os.path.join(venv_dir, "bin", "python3")


def has_required_modules():
    return all(importlib.util.find_spec(m) is not None for m in REQUIRED_MODULES)


def ensure_dependencies():
    """Ensure Flask, Flask-SQLAlchemy, and Werkzeug are importable; bootstrap .venv if needed."""
    if has_required_modules():
        return

    venv_dir = os.path.join(BASE_DIR, ".venv")
    vpy = venv_python_path(venv_dir)
    req_file = os.path.join(BASE_DIR, "requirements.txt")

    if not os.path.isfile(req_file):
        raise RuntimeError(f"Missing requirements.txt in {BASE_DIR}")

    # Create .venv if it doesn't exist yet
    if not os.path.isfile(vpy):
        print("First-time setup: creating local .venv environment...")
        try:
            import venv
            venv.create(venv_dir, with_pip=True)
        except Exception as exc:
            # Fallback to `python -m venv`
            res = subprocess.run([sys.executable, "-m", "venv", venv_dir], capture_output=True, text=True)
            if res.returncode != 0:
                raise RuntimeError(
                    "Could not create Python virtual environment (.venv).\n\n"
                    "On Ubuntu/Debian, install venv support with:\n"
                    "  sudo apt install python3-venv\n\n"
                    f"Details: {res.stderr or exc}"
                )

    # Ensure pip exists inside .venv and install requirements
    print("First-time setup: installing ThreadBook dependencies...")
    pip_check = subprocess.run([vpy, "-m", "pip", "--version"], capture_output=True, text=True)
    if pip_check.returncode != 0:
        subprocess.run([vpy, "-m", "ensurepip", "--upgrade"], check=False)

    install = subprocess.run(
        [vpy, "-m", "pip", "install", "--upgrade", "-r", req_file],
        capture_output=True,
        text=True,
    )
    if install.returncode != 0:
        raise RuntimeError(
            "Failed to install Python dependencies from requirements.txt.\n"
            "Make sure you have internet access for the initial setup.\n\n"
            f"Details:\n{install.stderr.strip() or install.stdout.strip()}"
        )

    # Re-exec inside the newly provisioned .venv
    if os.path.abspath(sys.executable) != os.path.abspath(vpy):
        rc = subprocess.call([vpy, os.path.abspath(__file__)] + sys.argv[1:])
        sys.exit(rc)


def find_available_port(preferred=5055):
    for port in [preferred] + list(range(5056, 5100)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            if sock.connect_ex(("127.0.0.1", port)) != 0:
                return port
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_for_server(url, timeout=15.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(f"{url}/api/config", timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.15)
    return False


def find_app_browser():
    system = platform.system()
    if system == "Windows":
        candidates = []
        for env_key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            base = os.environ.get(env_key)
            if not base:
                continue
            candidates.extend([
                os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
                os.path.join(base, "Google", "Chrome", "Application", "chrome.exe"),
                os.path.join(base, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
            ])
        for name in ("msedge", "chrome", "chromium", "brave"):
            found = shutil.which(name)
            if found:
                candidates.append(found)
        for path in candidates:
            if path and os.path.isfile(path):
                return path
    elif system == "Darwin":
        mac_candidates = [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
        ]
        for path in mac_candidates:
            if os.path.isfile(path):
                return path
    else:
        for name in (
            "chromium",
            "chromium-browser",
            "google-chrome",
            "google-chrome-stable",
            "microsoft-edge",
            "brave-browser",
        ):
            found = shutil.which(name)
            if found:
                return found
    return None


def get_initial_window_size():
    """Pick a comfortable window size that always fits above taskbars/docks."""
    sw, sh = 1280, 760
    if platform.system() == "Windows":
        try:
            import ctypes
            user32 = ctypes.windll.user32
            sw = int(user32.GetSystemMetrics(0)) or sw
            sh = int(user32.GetSystemMetrics(1)) or sh
        except Exception:
            pass
    else:
        detected = False
        try:
            import tkinter as tk
            root = tk.Tk()
            root.withdraw()
            sw = int(root.winfo_screenwidth()) or sw
            sh = int(root.winfo_screenheight()) or sh
            root.destroy()
            detected = True
        except Exception:
            pass
        if not detected:
            try:
                import re
                out = subprocess.check_output(["xrandr", "--current"], text=True, stderr=subprocess.DEVNULL)
                m = re.search(r"current\s+(\d+)\s+x\s+(\d+)", out)
                if m:
                    sw, sh = int(m.group(1)), int(m.group(2))
            except Exception:
                pass

    win_w = max(760, min(1240, int(sw * 0.88)))
    win_h = max(540, min(780, int(sh * 0.82)))
    pos_x = max(0, (sw - win_w) // 2)
    pos_y = max(0, (sh - win_h) // 2 - 16)
    return win_w, win_h, pos_x, pos_y


def main():
    ensure_dependencies()

    from werkzeug.serving import make_server
    from app import app

    dist_index = os.path.join(BASE_DIR, "static", "dist", "index.html")
    if not os.path.isfile(dist_index):
        raise RuntimeError(
            "Frontend bundle (static/dist/index.html) was not found.\n"
            "Run `npm install && npm run build` inside the `frontend/` directory."
        )

    port = find_available_port(int(os.environ.get("PORT", "5055")))
    url = f"http://127.0.0.1:{port}"

    server = make_server("127.0.0.1", port, app, threaded=True)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    if not wait_for_server(url):
        server.shutdown()
        raise RuntimeError(f"ThreadBook server failed to start on {url}.")

    win_w, win_h, pos_x, pos_y = get_initial_window_size()

    # 1. Prefer native pywebview window if installed
    try:
        import webview  # type: ignore
        webview.create_window(
            "ThreadBook",
            url,
            width=win_w,
            height=win_h,
            min_size=(360, 520),
        )
        webview.start()
        server.shutdown()
        return
    except ImportError:
        pass

    # 2. Otherwise launch Chromium/Edge/Chrome in standalone --app window mode
    browser_bin = find_app_browser()
    if browser_bin:
        profile_dir = os.path.join(BASE_DIR, "instance", "app_window_profile")
        os.makedirs(profile_dir, exist_ok=True)
        cmd = [
            browser_bin,
            f"--app={url}",
            f"--window-size={win_w},{win_h}",
            f"--window-position={pos_x},{pos_y}",
            f"--user-data-dir={profile_dir}",
            "--no-first-run",
            "--no-default-browser-check",
            "--class=ThreadBook",
        ]
        creationflags = subprocess.CREATE_NO_WINDOW if platform.system() == "Windows" else 0
        proc = subprocess.Popen(cmd, creationflags=creationflags)
        try:
            proc.wait()
        except KeyboardInterrupt:
            proc.terminate()
        finally:
            server.shutdown()
        return

    # 3. Last-resort fallback to system default browser
    webbrowser.open(url)
    print(f"ThreadBook running at {url}. Press Ctrl+C to stop.")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        server.shutdown()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        show_error_popup(
            "ThreadBook Launcher Error",
            f"{exc}\n\nDetails:\n{traceback.format_exc(limit=4)}",
        )
        sys.exit(1)
