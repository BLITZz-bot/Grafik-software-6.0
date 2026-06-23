import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pathlib import Path

app = FastAPI()
zip_file_path = None

@app.get("/")
def home():
    return {"status": "sharing_active"}

@app.get("/download")
def download_zip():
    if not zip_file_path or not Path(zip_file_path).exists():
        raise HTTPException(status_code=404, detail="File not found")

    filename = Path(zip_file_path).name
    return FileResponse(zip_file_path, filename=filename)

def start_server(zip_path: str, port: int = 8000):
    global zip_file_path
    zip_file_path = zip_path
    uvicorn.run(app, host="0.0.0.0", port=port)
