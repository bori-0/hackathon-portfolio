"""
API 모음. 이 폴더의 파일(언더바로 시작하지 않는 .py)마다 router 하나를 자동으로 붙인다.
새 API = 새 파일. 이 파일은 고칠 일이 없다 (여기를 여러 명이 고치면 충돌이 남).
"""
import importlib
import pkgutil

from fastapi import APIRouter

router = APIRouter()
for _m in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
    if not _m.name.startswith("_"):
        router.include_router(importlib.import_module(f"{__name__}.{_m.name}").router)
