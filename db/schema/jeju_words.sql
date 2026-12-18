-- 제주어사전 (개정증보 제주어사전, 2009) — 말로 기록(F-04)에서 제주어 낱말 풀이를 찾는 용도
-- 담당: backend · 채우기: python scripts/load_jeju_words.py (통째로 지우고 다시 넣음)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS jeju_words (
    word_id      INTEGER PRIMARY KEY,
    headword     TEXT NOT NULL,              -- 사전 표기 그대로 (ᄀᆞᄁᆞᆸ이, 가사-봉1(加沙峰))
    lemma        TEXT NOT NULL,              -- 하이픈·번호·한자 뺀 형태
    search_forms TEXT[] NOT NULL,            -- 찾기용: lemma + 아래아를 현대 한글로 바꾼 형태 (ᄒᆞ다 → 호다·하다·허다)
    homonym      SMALLINT,
    hanja        TEXT,
    pos          TEXT[] NOT NULL,            -- 품사 (기호 → 이름은 용례로 추정, 확인 필요)
    domain       TEXT,                       -- 분야 기호 그대로 (<어>, <동>, <지> …)
    is_affix     BOOLEAN NOT NULL,           -- 어미·접사 (낱말 찾기에서 뺄 것)
    definition   TEXT,                       -- 이 항목의 뜻풀이 (없으면 NULL)
    meaning      TEXT,                       -- 화면·AI용 뜻: 뜻풀이, 없으면 참조한 말의 뜻 (하이픈 정리)
    meaning_from INTEGER,                    -- meaning을 빌려 온 항목 (자기 자신이면 NULL)
    examples     JSONB NOT NULL DEFAULT '[]',  -- [{jeju, standard, proverb}]
    regions      TEXT[] NOT NULL DEFAULT '{}',
    synonyms     TEXT[] NOT NULL DEFAULT '{}',
    see_also     TEXT[] NOT NULL DEFAULT '{}',
    see_also_ids INTEGER[] NOT NULL DEFAULT '{}',
    old_form     TEXT[] NOT NULL DEFAULT '{}',
    short_form   TEXT,
    source       TEXT NOT NULL,              -- 출처 (N-01)
    page         SMALLINT NOT NULL,
    raw          TEXT NOT NULL,              -- 사전 원문 (파싱이 틀려도 원문으로 확인)
    flags        TEXT[] NOT NULL DEFAULT '{}'  -- 확인 필요 표시
);

CREATE INDEX IF NOT EXISTS jeju_words_search_forms ON jeju_words USING gin (search_forms);
CREATE INDEX IF NOT EXISTS jeju_words_lemma_trgm ON jeju_words USING gin (lemma gin_trgm_ops);
CREATE INDEX IF NOT EXISTS jeju_words_meaning_trgm ON jeju_words USING gin (meaning gin_trgm_ops);
