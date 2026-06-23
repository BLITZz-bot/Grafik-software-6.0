# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['face_recognition.py'],
    pathex=[],
    binaries=[],
    datas=[('..\\ui.html', '.'), ('..\\style.css', '.'), ('..\\ui_js_script.js', '.'), ('..\\app', 'app'), ('..\\network_utils.py', '.'), ('..\\qr_utils.py', '.'), ('..\\thumbnail_cache.py', '.'), ('..\\thumbnail_worker.py', '.')],
    hiddenimports=[],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='face_recognition',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=['..\\icon.ico'],
)
