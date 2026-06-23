# app/recognizer.py
from typing import List, Tuple
import numpy as np
import torch
from torch import nn  # kept for compatibility, even if not used now
from PIL import Image
from insightface.app import FaceAnalysis
import cv2

from utils import get_insightface_root


class FaceRecognizer:
    """
    Wraps face detection + embedding model using InsightFace.
    - FaceAnalysis (buffalo_l) for detection + 512-d embeddings
    """

    def __init__(self, device: torch.device):
        self.device = device

        # Where InsightFace models are stored (usually ~/.insightface)
        model_root = get_insightface_root()

        # ctx_id: -1 = CPU, >=0 = GPU index
        ctx_id = 0 if device.type == "cuda" else -1

        # Initialize InsightFace face analysis
        self.app = FaceAnalysis(
            name="buffalo_l",
            root=model_root,
        )
        # Detection size 640x640 is a good balance of speed/accuracy
        self.app.prepare(ctx_id=ctx_id, det_size=(640, 640))

    @torch.no_grad()
    def detect_and_embed(
        self, image: Image.Image
    ) -> Tuple[List[torch.Tensor], List[List[float]]]:
        """
        Detect faces and return:
        - embeddings: list of 1D tensors (512,)
        - boxes: list of [x1, y1, x2, y2] in original image coords
        """
        # Ensure RGB
        if image.mode != "RGB":
            image = image.convert("RGB")

        # PIL RGB -> numpy RGB
        img_rgb = np.array(image)

        # InsightFace expects BGR
        img_bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)

        faces = self.app.get(img_bgr)

        if not faces:
            return [], []

        embeddings: List[torch.Tensor] = []
        boxes: List[List[float]] = []

        for f in faces:
            # f.embedding is a numpy array
            emb = f.embedding.astype("float32")

            # Normalize for stability
            norm = np.linalg.norm(emb)
            if norm > 0:
                emb = emb / norm

            embeddings.append(torch.from_numpy(emb))  # 1D tensor (512,)
            x1, y1, x2, y2 = f.bbox
            boxes.append([float(x1), float(y1), float(x2), float(y2)])

        return embeddings, boxes

    # ===== NEW: helpers for single-face embedding (used by camera search) =====
    @torch.no_grad()
    def get_embedding(self, image: Image.Image) -> np.ndarray | None:
        """
        Return a single 512-D embedding (numpy float32) for the *largest* face
        in the image. If no face is found, returns None.
        """
        embeddings, boxes = self.detect_and_embed(image)
        if not embeddings:
            return None

        # pick largest face by bounding-box area
        if boxes:
            areas = [(b[2] - b[0]) * (b[3] - b[1]) for b in boxes]
            best_idx = int(np.argmax(areas))
        else:
            best_idx = 0

        emb = embeddings[best_idx]

        if isinstance(emb, torch.Tensor):
            emb = emb.detach().cpu().numpy()

        return np.asarray(emb, dtype=np.float32)

    @torch.no_grad()
    def extract_embedding(self, image: Image.Image) -> np.ndarray | None:
        """
        Alias to get_embedding(), kept so API.search_face_from_image can call
        either `extract_embedding` or `get_embedding`.
        """
        return self.get_embedding(image)
    # ========================================================================

    @staticmethod
    def embedding_to_bytes(emb: torch.Tensor) -> bytes:
        """Serialize embedding for DB (float32)."""
        return emb.numpy().astype("float32").tobytes()

    @staticmethod
    def bytes_to_embedding(data: bytes) -> torch.Tensor:
        """Deserialize embedding from DB."""
        import numpy as np

        arr = np.frombuffer(data, dtype="float32")
        return torch.from_numpy(arr)

    @staticmethod
    def cosine_similarity(a: torch.Tensor, b: torch.Tensor) -> float:
        return float(torch.nn.functional.cosine_similarity(a, b, dim=0))
