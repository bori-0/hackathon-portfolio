// 화면 문구: copy/<화면id>.json (편집툴 '화면 문구'에서 고침). 코드에 글을 직접 쓰지 말고 t("키", "기본값")으로.
export async function loadCopy(screenId) {
  let texts = {};
  try { texts = await (await fetch(`copy/${screenId}.json`, { cache: "no-cache" })).json(); } catch {}
  return (key, fallback = "") => (key in texts ? texts[key] : fallback);
}
