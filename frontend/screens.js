// project.json screens에서 만든 화면·API 목록 (편집툴 'IA를 화면에 반영'이 다시 씀). nav:false 화면은 탭바에 안 보임
export const SCREENS = [
  {
    "id": "s-01",
    "name": "홈 (특보와 오늘 할 일)",
    "route": "/",
    "desc": "특보 카드(지역·수온·단계), 오늘 할 일, 출하 판단 입구, 주간 수온",
    "apis": [
      "status",
      "tasks",
      "task_check"
    ],
    "nav": true,
    "tab": "홈"
  },
  {
    "id": "s-02",
    "name": "오늘 할 일",
    "route": "/s-02",
    "desc": "단계별 할 일 체크, 질병 공통 점검, 용존산소 입력",
    "apis": [],
    "nav": false,
    "tab": "홈"
  },
  {
    "id": "s-03",
    "name": "지금 출하할까, 더 키울까",
    "route": "/s-03",
    "desc": "출하 크기 수조의 손익 기준선, 가격 입력",
    "apis": [
      "shipment"
    ],
    "nav": false,
    "tab": "홈"
  },
  {
    "id": "s-04",
    "name": "말하기 (듣고 있어요)",
    "route": "/s-04",
    "desc": "화면 열기, 할 일 체크, 폐사 기록을 말로 한다",
    "apis": [
      "records"
    ],
    "nav": false,
    "tab": "말하기"
  },
  {
    "id": "s-05",
    "name": "다시 말해 주세요",
    "route": "/s-05",
    "desc": "알아들은 말을 보여 주고 다시 말하거나 직접 입력한다",
    "apis": [
      "record_draft",
      "record_save"
    ],
    "nav": false,
    "tab": "말하기"
  },
  {
    "id": "s-06",
    "name": "폐사 기록 확인 · 완료",
    "route": "/s-06",
    "desc": "마릿수를 한 번 확인한 뒤 저장하고, 고치기는 직접 입력으로 한다",
    "apis": [
      "report_guide"
    ],
    "nav": false,
    "tab": "말하기"
  },
  {
    "id": "s-07",
    "name": "내 정보",
    "route": "/s-07",
    "desc": "내 정보 관리, 기록, 앱 정보·문의, 수조 정보, 신고 안내로 가는 목록. 게스트에게는 회원가입·로그인 유도를 보여 준다",
    "apis": [],
    "nav": true,
    "tab": "내 정보"
  },
  {
    "id": "s-08",
    "name": "기록",
    "route": "/s-08",
    "desc": "남긴 폐사일지와 사육관리일지를 모아 본다",
    "apis": [],
    "nav": false,
    "tab": "내 정보"
  },
  {
    "id": "s-09",
    "name": "신고 안내 · 특약 없음",
    "route": "/s-09",
    "desc": "읍·면·동 신고, 10일 안 시·군·구 신고, 서류 목록, 남은 기한. 폐사 기록 직후와 내 정보 탭의 신고 안내 메뉴에서 열고, 특약 가입 여부에 따라 S-09 또는 S-10이 열린다",
    "apis": [],
    "nav": false,
    "tab": "내 정보"
  },
  {
    "id": "s-10",
    "name": "신고 안내 · 특약 있음",
    "route": "/s-10",
    "desc": "행정 신고와 수협 사고 접수, 보험금과 차액(추정)",
    "apis": [],
    "nav": false,
    "tab": "내 정보"
  },
  {
    "id": "a-01",
    "name": "스플래시",
    "route": "/a-01",
    "desc": "앱 로고를 보여 준다. 로그인된 기록이 있으면 홈(S-01)으로 바로 간다 [제안]",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "a-02",
    "name": "알림 권한 안내",
    "route": "/a-02",
    "desc": "알림 권한만 요청한다. 허용·거부 모두 시작 선택으로 간다",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "a-03",
    "name": "시작 선택",
    "route": "/a-03",
    "desc": "회원가입 / 연동 로그인 / 게스트 로그인 버튼과 \"이미 계정이 있으신가요? 로그인\" 링크",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "a-04",
    "name": "회원가입",
    "route": "/a-04",
    "desc": "약관 동의 → 정보 입력(아이디·비밀번호·이름·주소·휴대폰 번호) → 문자 인증",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "a-05",
    "name": "연동 로그인",
    "route": "/a-05",
    "desc": "카카오·구글·네이버 로그인. 신규는 약관 동의 → 이름 확인 → 주소 입력, 이미 가입한 사람은 홈으로 간다",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "a-06",
    "name": "로그인",
    "route": "/a-06",
    "desc": "아이디·비밀번호 로그인. 5번 연속 틀리면 5분간 막는다 [제안]",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "a-07",
    "name": "아이디 찾기",
    "route": "/a-07",
    "desc": "휴대폰 문자 인증 뒤 아이디 일부를 가려서 보여 준다",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "a-08",
    "name": "비밀번호 찾기",
    "route": "/a-08",
    "desc": "아이디와 휴대폰 문자 인증 뒤 새 비밀번호를 정한다",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "s-11",
    "name": "처음 설정",
    "route": "/s-11",
    "desc": "특보 해역(주소로 자동 표시, 확인·변경), 고수온 특약 가입 여부, 수조 정보(입식일·마릿수·평균 무게) 입력. 특약과 수조 정보는 건너뛰기 가능. 가입과 연동 로그인(신규)이 같은 화면을 쓴다",
    "apis": [],
    "nav": false,
    "tab": "처음 켰을 때"
  },
  {
    "id": "s-12",
    "name": "내 정보 관리",
    "route": "/s-12",
    "desc": "내 프로필, 해역·특약 설정, 알림 설정, 권한 설정 안내, 로그아웃, 회원 탈퇴(확인 창). 하위 화면을 어떻게 나눌지는 디자인과 정한다 [미정]",
    "apis": [],
    "nav": false,
    "tab": "내 정보"
  },
  {
    "id": "s-13",
    "name": "휴대폰 번호 변경",
    "route": "/s-13",
    "desc": "새 번호로 문자 인증을 다시 한다",
    "apis": [],
    "nav": false,
    "tab": "내 정보"
  },
  {
    "id": "s-14",
    "name": "수조 정보",
    "route": "/s-14",
    "desc": "수조 정보(입식일·마릿수·평균 무게)를 직접 입력·수정한다. 건너뛴 사용자에게 보내는 푸시와 폐사 기록 때의 입력 요청이 여기로 이어진다",
    "apis": [],
    "nav": false,
    "tab": "내 정보"
  },
  {
    "id": "s-15",
    "name": "앱 정보·문의",
    "route": "/s-15",
    "desc": "앱 정보와 문의 방법 [미정]",
    "apis": [],
    "nav": false,
    "tab": "내 정보"
  }
];
export const APIS = {
  "status": {
    "method": "GET",
    "path": "/api/status",
    "query": {
      "farm_id": "1"
    },
    "body": null
  },
  "tasks": {
    "method": "GET",
    "path": "/api/tasks",
    "query": {
      "farm_id": "1",
      "date": "2026-08-01"
    },
    "body": null
  },
  "task_check": {
    "method": "POST",
    "path": "/api/tasks/check",
    "query": {},
    "body": {
      "farm_id": 1,
      "task_id": 1,
      "date": "2026-08-01",
      "done": true
    }
  },
  "shipment": {
    "method": "POST",
    "path": "/api/shipment/compare",
    "query": {},
    "body": {
      "farm_id": 1,
      "fish_count": 5000,
      "avg_weight_kg": 1.2
    }
  },
  "record_draft": {
    "method": "POST",
    "path": "/api/records/draft",
    "query": {},
    "body": {
      "text": "오늘 아침 광어 30마리 폐사"
    }
  },
  "record_save": {
    "method": "POST",
    "path": "/api/records",
    "query": {},
    "body": {
      "farm_id": 1,
      "record_date": "2026-08-01",
      "kind": "폐사",
      "fish_count": 30,
      "content": "오늘 아침 광어 30마리 폐사",
      "raw_text": "오늘 아침 광어 30마리 폐사"
    }
  },
  "records": {
    "method": "GET",
    "path": "/api/records",
    "query": {
      "farm_id": "1"
    },
    "body": null
  },
  "report_guide": {
    "method": "GET",
    "path": "/api/report-guide",
    "query": {
      "farm_id": "1",
      "end_date": "2026-08-20"
    },
    "body": null
  }
};
