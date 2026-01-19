# Git Going - 변경 사항 (Changelog)

## 🚀 v0.2.0 - GitHub 저장소 연동 (2025-12-12)

### 📦 새로 추가된 기능

#### 1. **GitHub API 완전 통합**
사용자의 GitHub 계정과 연동하여 저장소를 관리할 수 있습니다.

**새 파일:** `src/lib/githubClient.ts`
- ✅ GitHub 저장소 목록 자동 조회
- ✅ 브랜치 정보 가져오기
- ✅ 브랜치 간 차이(Diff) 비교
- ✅ Webhook 생성/삭제 (향후 실시간 알림용)
- ✅ Rate Limit 자동 처리

**사용 예시:**
```typescript
// 사용자의 모든 GitHub 저장소 가져오기
const repos = await getUserRepositories();

// 두 브랜치 비교하기
const diff = await compareBranches('owner', 'repo', 'main', 'develop');
```

---

#### 2. **저장소 관리 페이지**
사용자가 웹 UI에서 GitHub 저장소를 선택하고 관리할 수 있는 새 페이지가 추가되었습니다.

**새 파일:** `src/pages/RepositoriesPage.tsx`

**제공 기능:**
- 📊 **통계 대시보드**
  - 전체 저장소 수
  - 연결된 저장소 수
  - 최근 분석된 저장소 수

- 🔗 **저장소 연결/해제**
  - "연결하기" 버튼으로 간편하게 저장소 추가
  - 연결 해제 기능

- 🔄 **실시간 새로고침**
  - GitHub에서 최신 저장소 정보 동기화

- 📋 **저장소 정보 표시**
  - 저장소 이름, 소유자
  - 공개/비공개 상태
  - 사용 언어
  - 마지막 업데이트 시간

**접근 방법:**
```
로그인 → /repositories 페이지 접속
```

---

#### 3. **저장소 카드 컴포넌트**
개별 저장소 정보를 보기 좋게 표시하는 카드 UI입니다.

**새 파일:** `src/components/RepositoryCard.tsx`

**특징:**
- 🎨 깔끔한 카드 디자인
- 🔒 공개/비공개 아이콘
- 📅 상대적 시간 표시 (예: "3시간 전")
- 🔗 GitHub 바로가기 링크
- ⚡ "충돌 보기" 버튼 (연결된 저장소만)

---

### 🔐 보안 강화

#### GitHub OAuth 권한 확장
GitHub 저장소에 접근하기 위해 OAuth 권한이 확장되었습니다.

**변경 파일:** `src/pages/LoginPage.tsx`

**Before:**
```typescript
await supabase.auth.signInWithOAuth({
    provider: 'github',
});
```

**After:**
```typescript
await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
        scopes: 'repo read:user',  // ← 저장소 접근 권한 추가
        redirectTo: `${window.location.origin}/architect`
    }
});
```

> ⚠️ **중요**: Supabase Dashboard → Authentication → Providers → GitHub에서 Scopes를 `repo`로 설정해야 합니다.

---

### 🗄️ 데이터베이스 스키마 (Supabase)

새로 추가된 3개의 테이블로 GitHub 데이터를 안전하게 저장합니다.

#### 테이블 1: `github_repositories`
사용자가 연결한 GitHub 저장소 정보를 저장합니다.

**주요 컬럼:**
- `repo_id` - GitHub 저장소 ID
- `repo_name` - 저장소 이름
- `owner` - 소유자
- `is_active` - 활성화 상태
- `last_analyzed_at` - 마지막 분석 시간
- `webhook_configured` - Webhook 설정 여부

**파일:** `supabase/github_repositories_table.sql`

---

#### 테이블 2: `conflict_detections`
브랜치 간 충돌 감지 결과를 저장합니다. (향후 사용)

**주요 컬럼:**
- `branch_from` / `branch_to` - 비교 대상 브랜치명
- `conflict_type` - 충돌 유형 (merge, logical, schema, dependency, style)
- `severity` - 심각도 (high, medium, low)
- `ai_suggestion` - AI가 제안한 해결 방법
- `fixed_code` - 수정된 코드

**파일:** `supabase/conflict_detections_table.sql`

---

#### 테이블 3: `github_webhooks`
GitHub에서 발생하는 이벤트(Push, PR)를 로깅합니다. (향후 사용)

**주요 컬럼:**
- `event_type` - 이벤트 종류 (push, pull_request)
- `ref` - 브랜치명
- `payload` - 전체 이벤트 데이터 (JSON)
- `processed` - 처리 완료 여부

**파일:** `supabase/github_webhooks_table.sql`

---

### 🛡️ Row Level Security (RLS)

모든 테이블에 RLS가 적용되어 **사용자는 자신의 데이터만 볼 수 있습니다**.

```sql
-- 예시: 사용자는 자신의 저장소만 조회 가능
CREATE POLICY "Users can view own repositories" ON public.github_repositories
    FOR SELECT USING (auth.uid() = user_id);
```

---

### 🔧 기술적 변경사항

#### 1. 패키지 추가
**파일:** `package.json`

```json
{
  "dependencies": {
    "@octokit/rest": "^20.0.2",           // GitHub API 클라이언트
    "@octokit/auth-oauth-app": "^7.0.1"   // OAuth 인증
  }
}
```

---

#### 2. 라우팅 개선
**파일:** `src/App.tsx`

새 라우트 추가:
```typescript
<Route path="/repositories" element={
    session ? <RepositoriesPage /> : <Navigate to="/login" replace />
} />
```

세션 관리 개선:
- `SessionContextProvider` 제거
- Supabase `auth.getSession()` 직접 사용
- `onAuthStateChange`로 실시간 세션 업데이트

---

#### 3. 환경 변수
**파일:** `.env.example`

추가된 변수:
```
VITE_GROQ_API_KEY="gsk_..."                    # AI 분석용 (기존)
VITE_GITHUB_WEBHOOK_SECRET="your_secret"       # Webhook 서명 검증용 (신규)
```

---

#### 4. .gitignore 강화
**파일:** `.gitignore`

**추가 보호 항목:**
```
# Gemini / Apollon Protocols (Secret Architecture)
GEMINI_ULTRA_COGNITION.md
GITHUB_CONFLICT_PREVENTION_PROTOCOL.md
DEBUG_LOG.md

# Gemini Artifact Directory (Internal Planning)
.gemini/

# Supabase SQL Files (contains DB schema)
supabase/
```

> ✅ **중요 문서는 GitHub에 업로드되지 않습니다.**

---

## 🌐 GitHub 연동 동작 방식

### 1️⃣ 로그인 흐름
```
사용자가 "GitHub로 로그인" 클릭
    ↓
GitHub OAuth 화면 (권한 요청)
    ↓
사용자가 권한 승인 (repo, read:user)
    ↓
GitHub → Supabase → Git Going 앱
    ↓
로그인 완료 + GitHub Token 저장
```

### 2️⃣ 저장소 연결 흐름
```
/repositories 페이지 접속
    ↓
GitHub API로 사용자 저장소 목록 조회
    ↓
사용자가 "연결하기" 버튼 클릭
    ↓
Supabase github_repositories 테이블에 저장
    ↓
연결 완료! (카드에 "연결됨" 배지 표시)
```

### 3️⃣ 데이터 흐름도
```
GitHub Account
    ↓ (OAuth Token)
githubClient.ts (Octokit)
    ↓ (API 호출)
GitHub REST API
    ↓ (저장소 데이터)
RepositoriesPage.tsx (UI)
    ↓ (사용자 클릭)
Supabase Database
    ↓ (저장)
github_repositories 테이블
```

---

## 🎯 현재 사용 가능한 기능

### ✅ 완료된 기능
- [x] GitHub 계정 연동 (OAuth)
- [x] 저장소 목록 조회
- [x] 저장소 연결/해제
- [x] 저장소 정보 표시
- [x] Supabase 데이터베이스 저장
- [x] 세션 관리
- [x] 보안 강화 (RLS)

### 🚧 진행 중 (Phase 4~6)
- [ ] 브랜치 충돌 자동 감지
- [ ] AI 기반 충돌 예측
- [ ] Webhook 실시간 알림
- [ ] 충돌 대시보드 UI
- [ ] 자동 수정 제안

---

## 📱 사용자 관점 변화

### Before (이전 버전)
```
Git Going = 코드 분석 도구
- 코드를 붙여넣으면 충돌 검사
- GitHub와 연동 없음
```

### After (현재 버전)
```
Git Going = GitHub 저장소 관리 + 코드 분석 도구
- GitHub 계정 로그인 가능
- 저장소 목록 자동 조회
- 저장소 선택하여 충돌 감지 준비
- 향후: 자동 브랜치 비교 및 충돌 알림
```

---

## 🔒 보안 및 개인정보

### 수집하는 데이터
- ✅ GitHub 저장소 메타데이터 (이름, 소유자, 언어 등)
- ✅ 브랜치 정보
- ✅ 사용자 이메일 (Supabase Auth)

### 수집하지 않는 데이터
- ❌ 저장소의 실제 코드 내용 (메모리에만 임시 보관)
- ❌ 커밋 히스토리 전체
- ❌ 개인 식별 정보 (GitHub 토큰은 Supabase가 암호화 보관)

### 데이터 보관 위치
- Supabase PostgreSQL (안전한 클라우드 DB)
- Row Level Security로 사용자 데이터 격리

---

## 🚀 다음 업데이트 예정

### Phase 4: 충돌 감지 엔진
- 브랜치 비교 자동화
- AI 기반 충돌 예측
- 수정 코드 자동 생성

### Phase 5: 실시간 모니터링
- GitHub Webhook 연동
- Push/PR 이벤트 자동 감지
- 브라우저 실시간 알림

### Phase 6: 충돌 대시보드
- 저장소별 충돌 현황
- 심각도별 필터링
- 충돌 히스토리 그래프

---

## 📞 지원

문제가 발생하면:
1. Supabase Dashboard에서 테이블 생성 확인
2. GitHub Provider Scopes 설정 확인
3. 환경 변수 (.env) 확인

---

**작성일:** 2025-12-12  
**커밋:** ad57175  
**버전:** v0.2.0
