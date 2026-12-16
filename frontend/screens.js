// project.json screens에서 만든 화면·API 목록 (편집툴 'IA를 화면에 반영'이 다시 씀). nav:false 화면은 탭바에 안 보임
export const SCREENS = [
  {
    "id": "s-01",
    "name": "홈",
    "route": "/",
    "desc": "수온, 특보 단계, 오늘 할 일",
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
    "name": "양식 정보 입력",
    "route": "/s-02",
    "desc": "마릿수, 무게 등 입력",
    "apis": [],
    "nav": true,
    "tab": "출하 판단"
  },
  {
    "id": "s-03",
    "name": "결정 카드",
    "route": "/s-03",
    "desc": "두 선택의 손익 기준 비교",
    "apis": [
      "shipment"
    ],
    "nav": false,
    "tab": "출하 판단"
  },
  {
    "id": "s-04",
    "name": "기록 목록",
    "route": "/s-04",
    "desc": "날짜별 할 일·폐사 기록",
    "apis": [
      "records"
    ],
    "nav": true,
    "tab": "기록"
  },
  {
    "id": "s-05",
    "name": "말로 기록",
    "route": "/s-05",
    "desc": "입력하고 초안 확인 후 저장",
    "apis": [
      "record_draft",
      "record_save"
    ],
    "nav": false,
    "tab": "기록"
  },
  {
    "id": "s-06",
    "name": "신고 안내",
    "route": "/s-06",
    "desc": "남은 기한, 신고처, 서류",
    "apis": [
      "report_guide"
    ],
    "nav": true,
    "tab": "신고 안내"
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
