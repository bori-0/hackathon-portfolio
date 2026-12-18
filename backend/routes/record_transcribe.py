"""
POST /api/records/transcribe — 녹음 → 받아쓴 문장 (F-04 말로 기록의 앞 단계). 받아쓴 문장은 화면 입력칸에 넣고, 초안은 record_draft가 만든다.
약속 id: record_transcribe (project.json api에 반영 전 — 팀 안내문의 변경안). 담당 역할: ai
요청: {"audio": "<녹음 파일 base64>", "mime": "audio/webm"}
응답: {"text": str}  — 빈 문자열이면 알아듣지 못한 것 → 화면이 직접 입력 칸을 보여 줌 (N-02)

.env (키는 여기에만):
  STT_API_KEY  = Groq 키. 비어 있으면 mock 문장을 돌려준다
  STT_BASE_URL = https://api.groq.com/openai/v1 (기본값. OpenAI 호환 /audio/transcriptions)
  STT_MODEL    = whisper-large-v3 (기본값)
녹음과 받아쓴 문장은 저장하지도, 로그에 남기지도 않는다 (개인정보).
"""
import base64
import binascii
import json
import os
import urllib.error
import urllib.request
import uuid

from fastapi import APIRouter, Body, HTTPException, Response

from .. import ai_client
from ._mock import mock

router = APIRouter()

MAX_BYTES = 5 * 1024 * 1024  # 1분 녹음(webm)은 1MB 안팎. Groq 무료 한도(25MB)보다 훨씬 작게 막는다
EXT = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-wav": "wav",
       "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/flac": "flac"}
# 현장 용어 힌트: 비슷한 소리를 이 낱말로 적도록 돕는다. 문장 뜻을 바꾸지는 않는다
HINT = "광어, 넙치, 양식장, 수조, 폐사, 수온, 예비특보, 주의보, 경보, 산소, 액화산소, 사료, 출하, 마리"
# Whisper가 조용한 녹음에서 지어내는 것으로 알려진 문장들 → 알아듣지 못한 것으로 본다
GHOST = ("시청해 주셔서 감사합니다", "구독과 좋아요", "MBC 뉴스", "다음 영상에서 만나요")


def _multipart(fields: dict, filename: str, data: bytes, ctype: str) -> tuple[bytes, str]:
    """표준 라이브러리만으로 파일 업로드 본문(multipart/form-data)을 만든다 (새 패키지 설치 없이)."""
    b = uuid.uuid4().hex
    out = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items()]
    out.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\n'
               f"Content-Type: {ctype}\r\n\r\n".encode() + data + b"\r\n")
    out.append(f"--{b}--\r\n".encode())
    return b"".join(out), f"multipart/form-data; boundary={b}"


@router.post("/api/records/transcribe")
def record_transcribe(payload: dict = Body(default={}), response: Response = None):
    key = os.environ.get("STT_API_KEY", "")
    if not key:
        return mock(response, {"text": "오늘 아침 2번 수조 광어 서른두 마리 폐사"})

    raw = str(payload.get("audio") or "")
    if raw.startswith("data:") and "," in raw:  # 화면이 data:audio/webm;base64,... 모양으로 보내도 받는다
        raw = raw.split(",", 1)[1]
    if not raw:
        return {"text": ""}
    try:
        audio = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(400, "녹음 파일을 읽지 못했어요")
    if len(audio) > MAX_BYTES:
        raise HTTPException(413, "녹음이 너무 길어요. 1분 안으로 말해 주세요")

    mime = str(payload.get("mime") or "audio/webm").split(";")[0].strip().lower()  # audio/webm;codecs=opus → audio/webm
    ai_client._check_limit()  # AI 호출 제한(AI_RATE_PER_MIN · AI_DAILY_LIMIT)을 같이 쓴다

    base = os.environ.get("STT_BASE_URL") or "https://api.groq.com/openai/v1"
    fields = {"model": os.environ.get("STT_MODEL") or "whisper-large-v3", "language": "ko",
              "prompt": HINT, "response_format": "json", "temperature": "0"}
    body, ctype = _multipart(fields, f"rec.{EXT.get(mime, 'webm')}", audio, mime)
    req = urllib.request.Request(f"{base.rstrip('/')}/audio/transcriptions", data=body, method="POST",
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": ctype,
                                          "User-Agent": "gwangeohae-backend"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            text = str(json.loads(r.read()).get("text", "")).strip()
    except urllib.error.HTTPError as e:
        if e.code == 429:
            raise ai_client.AILimit("음성인식 무료 한도를 넘었어요. 잠시 뒤 다시 하거나 직접 입력해 주세요")
        raise HTTPException(502, f"음성인식 서버 오류 {e.code}. 직접 입력해 주세요")  # 응답 본문(녹음 내용 포함 가능)은 남기지 않음
    except (urllib.error.URLError, TimeoutError):
        raise HTTPException(504, "음성인식 서버에 연결하지 못했어요. 직접 입력해 주세요")

    if any(g in text for g in GHOST):
        text = ""
    return {"text": text}
