-- 기록물 양식 목록 (기록물 예시 양식 11종, 2026-12-18 팀 초안) — 양식 ↔ 저장 표 매핑의 기준
-- 담당: backend · 이 파일을 다시 돌리면 아래 내용으로 덮어쓴다 (db_init을 여러 번 돌려도 안전)
-- official: 공식 서식이 있는지 (있어도 이 서비스의 표는 초안·기록용, 제출은 공식 서식으로)
CREATE TABLE IF NOT EXISTS record_forms (
    form_key     TEXT PRIMARY KEY,                  -- 영문 키 (화면·API에서 쓰는 이름)
    name         TEXT NOT NULL,                     -- 양식 이름
    table_name   TEXT NOT NULL,                     -- 저장하는 표
    when_to_use  TEXT NOT NULL,                     -- 쓰는 때
    basis        TEXT NOT NULL,                     -- 근거와 주의 (N-01)
    official     BOOLEAN NOT NULL DEFAULT false,    -- 공식 서식 여부
    sort_order   SMALLINT NOT NULL DEFAULT 0
);

INSERT INTO record_forms (form_key, name, table_name, when_to_use, basis, official, sort_order) VALUES
('mortality', '폐사일지', 'rec_mortality', '폐사가 생길 때',
 '날짜·수조 번호·폐사 마릿수·크기는 필수. 증상 메모는 본 대로 적고 병명은 판정하지 않음. 큰고기·작은고기 구분 기준은 확인 필요. 병성감정의뢰서의 ''주요 임상증상'', ''폐사량(기간)'' 작성에 참고. 수조 번호 근거: 양식장 HACCP 점검기준표.', false, 1),
('daily_care', '사육관리일지', 'rec_daily_care', '매일, 수조별',
 '국립수산과학원 「넙치 양식기술 매뉴얼」 p.124(수온·용존산소·물 색·탁도·태풍·호우·적조), p.126(폐사어 반출 기록). 날짜·수조 번호·작성자 칸은 팀이 정함. 사료 급이량·환수량·사육 마릿수 추가는 검토 중(제안).', false, 2),
('disease', '어병관리대장', 'rec_disease', '병이 의심될 때만',
 '매뉴얼 p.121(진단·조치·환경 기록), p.122(병어 선별·격리·도구 소독·기록 보관). 진단 결과·진단자는 수산질병관리사 등 전문가 진단을 옮겨 적음. 전염병이 의심되면 시장·군수·구청장에게 신고(p.121).', false, 3),
('medicine', '약품관리대장', 'rec_medicine', '약품·소독제를 쓸 때',
 '매뉴얼 p.125, 양식장 HACCP 점검기준표(별지 제2호서식). 약품명·사용량·휴약 만료일은 처방 내용을 옮겨 적음. 추천이나 계산은 하지 않음.', false, 4),
('stocking', '입식일지', 'rec_stocking', '입식할 때',
 '입식 신고는 들인 날부터 20일 이내(규정 제9조④). 건강증명서 또는 병성감정 결과통지서 확인(매뉴얼 p.120). 매매전표 등 구입 서류는 함께 보관.', false, 5),
('shipment', '출하일지', 'rec_shipment', '출하할 때',
 '출하·판매 신고는 다음 달 5일까지(규정 제9조④). 출하 때 약품 사용 내역과 휴약 만료 기간을 확인해 기록(HACCP 점검기준표). 휴약기간은 약을 쓴 뒤 출하하지 않고 기다려야 하는 기간.', false, 6),
('tank_status', '양어현황판', 'tanks', '수조 현황이 바뀔 때(입식·출하·폐사 뒤)',
 '현재 사육 현황을 한눈에 보는 표. 공식 서식은 없고 팀 제안. 칸은 기능 문서의 ''수조 정보''(수조 번호, 현재 마릿수, 평균 무게, 입식일) 기준. 나중에는 입식일지·출하일지·폐사일지·사육관리일지 값으로 자동 표시하는 것이 목표.', false, 7),
('disease_test_request', '병성감정의뢰서', 'rec_disease_test_request', '병성감정을 의뢰할 때',
 '공식 별지 제1호서식(수산생물병성감정 실시방법에 관한 고시, 개정 2023.12.11.)에서 신청인이 쓰는 항목을 정리한 표. 접수번호·접수일자·처리기간은 신청인이 적지 않음. 검사의뢰 항목과 개인정보는 사람이 직접 적고, 제출은 공식 서식으로 함. ''주요 임상증상'', ''폐사량(기간)''은 폐사일지를 참고.', true, 8),
('disease_test_result', '결과통지서', 'rec_disease_test_result', '감정 결과를 받았을 때',
 '병성감정 실시기관이 발급하는 서류. 양식을 만들지 않고, 받은 서류의 사진·파일 보관 위치와 결과 요약만 적음(팀 제안). 입식 때 건강증명서 또는 결과통지서를 확인하는 것과 이어짐(매뉴얼 p.120).', true, 9),
('water_test', '수질분석결과서', 'rec_water_test', '수질 검사 결과를 받았을 때',
 '검사기관이 발급하는 서류. 양식을 만들지 않고, 받은 서류의 사진·파일 보관 위치와 결과 요약만 적음(팀 제안).', true, 10),
('damage_report', '어업피해신고서', 'rec_damage_report', '피해가 생겨 신고할 때',
 '공식 서식은 어업피해발생신고서(별지 제1호), 지체 없이 읍·면·동장에게 신고(요령 제6조①). 서식 파일이 없어 신고한 내용을 남기는 기록표만 만듦(팀 제안). 재난 종료 후 10일 이내 시장·군수·구청장 신고(규정 제9조③)와의 관계는 정책과 확인 필요.', true, 11)
ON CONFLICT (form_key) DO UPDATE SET
    name = EXCLUDED.name, table_name = EXCLUDED.table_name, when_to_use = EXCLUDED.when_to_use,
    basis = EXCLUDED.basis, official = EXCLUDED.official, sort_order = EXCLUDED.sort_order;
