"""
광어해 서비스 백엔드. 저장소 루트에서:
    uvicorn backend.main:app --reload --host 0.0.0.0 --port 8010
/docs 에서 API를 하나씩 시험할 수 있어요. 연결 약속(API 모양)은 project.json의 api가 원본이에요.
"""
import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()
from .routes import router  # noqa: E402  (.env를 먼저 읽고 가져온다)

app = FastAPI(title="광어해 API")
# 화면 개발 서버(다른 포트)에서 부를 수 있게 허용. 팀원 노트북·휴대폰에서도 열도록 같은 와이파이 주소는 모두 허용
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=os.environ.get("CORS_ORIGIN_REGEX", r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.\d+\.\d+\.\d+)(:\d+)?"),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Mock"],
)
app.include_router(router)


@app.get("/api/health")
def health():
    return {"ok": True}


# AI 호출 제한(공개 주소로 열었을 때 비용 폭주 방지): .env의 AI_RATE_PER_MIN · AI_DAILY_LIMIT
try:
    from . import ai_client  # noqa: E402

    @app.middleware("http")
    async def _who(request, call_next):
        fwd = request.headers.get("x-forwarded-for", "")
        ai_client.CLIENT.set((fwd.split(",")[0].strip() or (request.client.host if request.client else "")) or "?")
        return await call_next(request)

    @app.exception_handler(ai_client.AILimit)
    async def _ai_limit(_, e):
        from fastapi.responses import JSONResponse
        return JSONResponse({"detail": str(e)}, status_code=429)
except ImportError:
    pass


# ---- 화면도 이 서버가 같이 내보낸다 → 배포·공유 링크가 주소 하나로 끝남 (API 경로가 먼저 잡히도록 맨 마지막)
if os.environ.get("SERVE_FRONTEND", "1") == "1":
    from fastapi.staticfiles import StaticFiles  # noqa: E402

    _front = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")
    if os.path.isdir(_front):
        app.mount("/", StaticFiles(directory=_front, html=True), name="front")
