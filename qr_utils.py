import qrcode
from pathlib import Path

def generate_qr(url: str, save_path: str) -> str:
    img = qrcode.make(url)
    save_path = Path(save_path)
    save_path.parent.mkdir(exist_ok=True, parents=True)
    img.save(save_path)
    return str(save_path)

