# Git Going - Supabase Database Setup

## 📋 테이블 목록

### 1. `reviews` 
사용자 후기 저장 (기존)

### 2. `github_repositories`
GitHub 저장소 연동 정보
- 사용자별 연결된 저장소 메타데이터
- Webhook 설정 상태
- 마지막 분석 시간 추적

### 3. `conflict_detections`
충돌 감지 결과 저장
- 브랜치 간 충돌 정보
- AI 분석 및 제안 사항
- 심각도 분류 (high/medium/low)

### 4. `github_webhooks`
GitHub Webhook 이벤트 로그
- Push, Pull Request 이벤트
- 실시간 처리 상태 추적

---

## 🚀 설치 순서

Supabase Dashboard → SQL Editor에서 다음 순서로 실행하세요:

```bash
1. github_repositories_table.sql     # 저장소 정보 테이블
2. conflict_detections_table.sql     # 충돌 감지 테이블
3. github_webhooks_table.sql         # Webhook 로그 테이블
```

> ⚠️ **중요**: 테이블 간 외래키 관계가 있으므로 반드시 순서대로 실행하세요.

---

## 🔐 Row Level Security (RLS)

모든 테이블은 RLS가 활성화되어 있습니다:
- 사용자는 **자신의 데이터만** 조회/수정/삭제 가능
- Webhook 수신은 `anon` 권한으로 허용

---

## 🧪 테스트 쿼리

### 저장소 목록 조회
```sql
SELECT * FROM github_repositories WHERE user_id = auth.uid();
```

### 충돌 감지 결과 조회 (심각도 높은 것만)
```sql
SELECT * FROM conflict_detections 
WHERE user_id = auth.uid() AND severity = 'high'
ORDER BY detected_at DESC;
```

### Webhook 이벤트 로그
```sql
SELECT * FROM github_webhooks 
WHERE user_id = auth.uid() 
ORDER BY received_at DESC 
LIMIT 10;
```

---

## 📊 관계도

```
auth.users
    ├── github_repositories (user_id)
    │   ├── conflict_detections (repository_id)
    │   └── github_webhooks (repository_id)
    ├── conflict_detections (user_id)
    └── github_webhooks (user_id)
```

---

## 🔄 데이터 마이그레이션

새 필드 추가 시:
```sql
ALTER TABLE github_repositories ADD COLUMN new_field TEXT;
```

기존 데이터 업데이트:
```sql
UPDATE github_repositories SET new_field = 'default_value' WHERE new_field IS NULL;
```
