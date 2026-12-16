// 서비스 백엔드 부르기. 주소는 화면을 연 곳 기준으로 자동
//  - 배포 주소·공유 링크(https, 포트 없음)나 서비스 서버가 화면까지 내보낼 때(:8010) → 같은 주소
//  - 화면 개발 서버·편집툴 미리보기에서 열면 → 같은 컴퓨터의 서비스 포트(:8010)
const SAME_ORIGIN = location.port === "" || location.port === "8010";
export const API_BASE = window.API_BASE ?? (SAME_ORIGIN ? "" : `${location.protocol}//${location.hostname}:8010`);

export async function call(api, { query = {}, body } = {}) {
  let path = api.path;
  const q = { ...(api.query || {}), ...query };
  for (const k of Object.keys(q)) if (path.includes(`{${k}}`)) { path = path.replace(`{${k}}`, encodeURIComponent(q[k])); delete q[k]; }
  const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== "" && v != null)).toString();
  const res = await fetch(API_BASE + path + (qs ? "?" + qs : ""), {
    method: api.method,
    headers: { "Content-Type": "application/json" },
    body: ["POST", "PUT", "PATCH"].includes(api.method) ? JSON.stringify(body ?? api.body ?? {}) : undefined,
  });
  if (!res.ok) throw new Error(`API 오류 ${res.status}`);
  return { data: await res.json(), mock: res.headers.get("X-Mock") === "1" };
}
