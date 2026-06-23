# app/face_recognition.py
import argparse
import logging
import sys

import torch
import webview


from settings import Settings
from api import API
from pathlib import Path
import os
import sys

def get_resource_path(relative_path: str) -> str:
    """
    Returns correct file path whether running as script or frozen with PyInstaller.
    """
    try:
        # When running as a PyInstaller EXE
        base_path = sys._MEIPASS
    except Exception:
        # When running normally (script mode)
        base_path = os.path.abspath(os.path.dirname(__file__))

    return os.path.join(base_path, relative_path)


def get_appdata_path(appname: str = "face_recognition") -> Path:
    """
    Return a Path for storing app-specific data.
    Creates the directory if it doesn't exist.
    """
    try:
        if sys.platform == "win32":
            base = os.environ.get("LOCALAPPDATA") or os.environ.get("APPDATA")
            if base:
                path = Path(base) / appname
            else:
                path = Path.home() / f".{appname}"
        elif sys.platform == "darwin":
            path = Path(os.environ.get("HOME", Path.home())) / "Library" / "Application Support" / appname
        else:
            # linux / unix
            base = os.environ.get("XDG_DATA_HOME")
            if base:
                path = Path(base) / appname
            else:
                path = Path.home() / ".local" / "share" / appname

        path.mkdir(parents=True, exist_ok=True)
        return path
    except Exception:
        # Last-resort fallback to home folder
        fallback = Path.home() / f".{appname}"
        try:
            fallback.mkdir(parents=True, exist_ok=True)
        except Exception:
            pass
        return fallback


def setup_logging(debug: bool = False) -> None:
    level = logging.DEBUG if debug else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )


def detect_device(force_cpu: bool = False) -> torch.device:
    if force_cpu:
        logging.info("Forcing CPU usage.")
        return torch.device("cpu")

    if torch.cuda.is_available():
        idx = 0
        logging.info("CUDA available: True")
        logging.info("CUDA version: %s", torch.version.cuda)
        logging.info("Using GPU %d: %s", idx, torch.cuda.get_device_name(idx))
        return torch.device(f"cuda:{idx}")

    logging.info("CUDA available: False, using CPU.")
    return torch.device("cpu")


def log_banner(device: torch.device) -> None:
    logging.info("=" * 60)
    logging.info("Face Recognition Photo Organizer")
    logging.info("=" * 60)
    logging.info("PyTorch version: %s", torch.__version__)
    logging.info("Device: %s", device)
    if device.type == "cuda":
        logging.info("CUDA version: %s", torch.version.cuda)
        logging.info("GPU device: %s", torch.cuda.get_device_name(0))
    logging.info("=" * 60)


def parse_args():
    p = argparse.ArgumentParser("Face Recognition Photo Organizer")
    p.add_argument("--minimized", action="store_true",
                   help="Start minimized to tray")
    p.add_argument("--cpu-only", action="store_true",
                   help="Force CPU even if GPU exists")
    p.add_argument("--debug", action="store_true",
                   help="Enable debug logging")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    setup_logging(args.debug)

    try:
        device = detect_device(force_cpu=args.cpu_only)
        log_banner(device)

        settings_path = get_appdata_path()
        settings = Settings(str(settings_path))

        logging.info("Settings file: %s", settings.settings_file)

        api = API(settings, device=device)  # <— pass device into API

        ui_html_path = get_resource_path("ui.html")

        window = webview.create_window(
            "Face Recognition Photo Organizer",
            ui_html_path,
            js_api=api,
            width=settings.get("window_width", 1200),
            height=settings.get("window_height", 800),
            resizable=True,
            frameless=True,
            easy_drag=False,
            hidden=args.minimized,
        )

        api.set_window(window)

        webview.start(debug=args.debug)

        api.close()
        return 0

    except Exception:
        logging.exception("Fatal error in main loop")
        return 1


if __name__ == "__main__":
    sys.exit(main())
