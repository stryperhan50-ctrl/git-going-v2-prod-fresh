# 🔍 Git Going: 충돌 감시 디버깅 가이드

## 현재 상황

VS Code 확장이 실행 중이지만 **충돌 감시(conflict detection)가 작동하지 않음**.

## 🔧 디버그 단계

### 1️⃣ Extension Host 콘솔 확인

Extension Development Host (VS Code 별도 창)에서:
- **Help → Toggle Developer Tools** (또는 **Ctrl+Shift+I**)
- **Console** 탭 열기
- `[Git Going]` 로그 메시지 확인

**예상 로그:**
```
[Git Going] updateDiagnostics called for: /path/to/file.ts
[Git Going] Monitoring enabled: true
[Git Going] Analyzing code (1234 chars)
[Git Going] Found 2 issues: [...]
[Git Going] Set 2 diagnostics
```

### 2️⃣ 테스트용 코드 파일 생성

Extension Host에서:
1. **파일 → 새 파일** (또는 **Cmd+N**)
2. 다음 코드 붙여넣기:

```javascript
var myVar = 5;
console.log('test');
```

3. **언어 선택** → `JavaScript` 선택
4. **Save** (Cmd+S) → `test.js`로 저장

### 3️⃣ 충돌 감시 확인

파일을 저장하면:
- ✅ **상태바**(하단 우측)에 `$(alert) 2 Issues` 표시되어야 함
- ✅ **빨간 물결선(squiggle)** 아래에 나타나야 함
- ✅ 콘솔에 `[Git Going] Found 2 issues` 로그 출력

### 4️⃣ 문제 없으면 다음 확인

#### 4-1️⃣ Monitoring 토글 확인

사이드바(좌측)에서:
- **Git Going** 뷰 확인
- "Enable Monitoring" 토글이 켜져 있는지 확인
- 꺼져 있으면 **클릭해서 활성화**

#### 4-2️⃣ DevTools 콘솔 에러 확인

Console에서 빨간 에러 메시지 확인:
- `Cannot find module 'detectIssues'` → import 문제
- `undefined is not a function` → 함수 정의 문제
- `Range is invalid` → 문제 범위(line, column) 계산 오류

#### 4-3️⃣ 파일 언어 확인

상태바에서 우측 끝 `{ }` 아이콘 클릭:
- **JavaScript**, **TypeScript**, **TSX**, **JSX** 중 하나여야 함
- **Plain Text** 또는 **Markdown**이면 감시 안 함

### 5️⃣ 콘솔 로그 상세 분석

로그가 다음 순서로 나타나야 함:

```
[Git Going] Initial scan: /path/to/test.js
[Git Going] updateDiagnostics called for: /path/to/test.js
[Git Going] Monitoring enabled: true
[Git Going] Analyzing code (45 chars)
[Git Going] Found 2 issues: [
  { type: 'style', message: 'Use of "var" is deprecated', ... },
  { type: 'style', message: 'Console.log detected', ... }
]
[Git Going] Set 2 diagnostics
```

**만약 이 로그가 안 나타나면:**
- 1️⃣ **Monitoring이 false** → 사이드바 토글 확인
- 2️⃣ **언어 미지원** → JS/TS만 지원
- 3️⃣ **node_modules 파일** → 제외됨
- 4️⃣ **non-file URI** → git:// 같은 특수 스키마는 제외

## 🔧 빠른 수정

### 수정 안 되면 Hard Refresh

Extension Host에서:
1. **F1** (또는 **Cmd+Shift+P**)
2. `Developer: Reload Window` 입력 + Enter
3. 또는 **Ctrl+R**

### 문제가 계속되면 재컴파일

호스트 외부 터미널에서:
```bash
cd /Users/admin/Desktop/git-going-v2/vscode-extension
npm run compile
```

그 후 Extension Host에서 Reload.

### 모니터링 명시적 활성화

사이드바 **Git Going** 뷰에서:
- **Enable Monitoring** 토글 확인
- OFF → ON으로 전환

## 📊 예상 동작

| 파일 유형 | 예상 | 설명 |
|----------|------|------|
| `.js`, `.ts` | ✅ 감시 | 지원 |
| `.jsx`, `.tsx` | ✅ 감시 | 지원 |
| `.md`, `.json` | ❌ 무시 | 미지원 |
| `node_modules/*` | ❌ 무시 | 제외 |
| git:// URI | ❌ 무시 | 파일 스키마만 |

## 🎯 예상 감시 이슈

현재 감시하는 패턴:

```
1. Git conflict markers: <<<<, ====, >>>>
2. var 키워드 사용
3. console.log() 호출
4. alert() 호출
5. 깊은 상대 경로 import (../../..)
```

## 📝 디버그 체크리스트

- [ ] DevTools Console 열음
- [ ] 테스트 `.js` 파일 생성
- [ ] 파일 언어가 JavaScript 또는 TypeScript
- [ ] 사이드바 Monitoring 토글이 ON
- [ ] Console에 `[Git Going]` 로그 나타남
- [ ] 상태바에 Issue 카운트 표시됨
- [ ] 에디터에 빨간 물결선(diagnostic)이 나타남

## 🆘 여전히 안 되면

터미널에서:
```bash
# 1. 전체 rebuild
cd vscode-extension
rm -rf out
npm run compile

# 2. Extension Host 강제 종료 후 재시작
# VS Code 창 닫고 다시 실행
code --extensionDevelopmentPath=$PWD
```

---

**핵심: Console 로그를 보면 어디서 문제가 발생했는지 바로 알 수 있습니다!** 🔍
