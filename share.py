import os
import zipfile
from pathlib import Path
from typing import List

def create_person_zip(person_name: str, photo_paths: List[str], output_dir: str) -> str:
    output_dir = Path(output_dir)
    output_dir.mkdir(exist_ok=True, parents=True)

    zip_path = output_dir / f"{person_name.replace(' ', '_')}.zip"

    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for photo in photo_paths:
            photo_path = Path(photo)
            if photo_path.exists():
                zipf.write(photo_path, photo_path.name)

    return str(zip_path)
