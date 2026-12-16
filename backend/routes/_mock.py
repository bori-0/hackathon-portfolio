"""가짜 데이터(mock) 표시. mock 응답에는 X-Mock: 1 머리글이 붙어서 편집툴·검사가 '아직 가짜'로 본다."""
from fastapi import Response


def mock(response: Response, data):
    response.headers["X-Mock"] = "1"
    return data
