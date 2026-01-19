# Git Going: VS Code Extension Integration

## 📋 개요

원래 Chrome 확장(`chrome-extension`) 및 웹 앱(`src`)의 Git Going AI 아키텍처 도구가 이제 **VS Code 확장**으로도 작동합니다.

## 🎯 구조

```
vscode-extension/
├── src/
│   ├── extension.ts          ← 메인 확장 호스트 (명령, webview, 메시지 처리)
│   ├── SidebarProvider.ts    ← 사이드바 UI
│   ├── architectEngine.ts    ← 코드 분석 로직
│   ├── services/
│   │   ├── auth.ts          ← Supabase 인증
│   │   └── supabase.ts      ← Supabase 서비스
│   └── ...
├── out/                      ← TypeScript 컴파일 결과 (자동 생성)
└── package.json
```

## 🚀 실행 방법

### 1️⃣ 개발 모드 (Watch + Extension Development Host)

**터미널 1 (감시 모드)**:
```bash
cd vscode-extension
npm run watch
# 파일 변경 시 자동으로 out/ 폴더에 JS 컴파일
```

**터미널 2 (또는 VS Code에서 F5)**:
```bash
cd vscode-extension
code --extensionDevelopmentPath=$PWD
```

또는 VS Code에서:
- `vscode-extension` 폴더 열기
- **F5** 키 누르기 → Extension Development Host 실행

### 2️⃣ 명령 팔레트에서 실행

Extension Development Host가 열리면:
- **Ctrl+Shift+P** (또는 **Cmd+Shift+P** on Mac)
- `Git Going: Open Architect Mode` 입력 + Enter
- Webview 패널이 우측에 열림

### 3️⃣ 코드 분석

1. 코드 파일 열기 (`.ts`, `.js`, `.tsx`, `.jsx`)
2. `Git Going: Open Architect Mode` 명령 실행
3. 우측 패널에서 **"✨ Analyze Code"** 클릭
4. 분석 결과와 수정된 코드 확인
5. **"✅ Apply Fix"** 클릭으로 파일에 적용

## 🔧 주요 기능

| 명령 | 설명 |
|------|------|
| `git-going.openArchitectMode` | Architect 패널 열기 |
| `git-going.login` | Supabase 로그인 |
| `git-going.logout` | 로그아웃 |
| `git-going.fixAllIssues` | 열린 파일의 모든 이슈 자동 수정 |

## 📡 통신 구조

### Extension ↔ Webview 메시지

```typescript
// Webview → Extension
vscodeApi.postMessage({
  type: 'REQUEST_EDITOR_CONTEXT' | 'ANALYZE_CODE' | 'APPLY_FIX' | ...
  data: { ... }
})

// Extension → Webview
webview.postMessage({
  type: 'EDITOR_CONTEXT' | 'ANALYSIS_RESULT' | 'ERROR' | ...
  data: { ... }
})
```

### 예시 흐름

1. Webview가 `REQUEST_EDITOR_CONTEXT` 전송
2. Extension이 현재 에디터의 코드 읽음
3. `EDITOR_CONTEXT` 응답으로 코드 전송
4. Webview에 코드 표시
5. 사용자가 "Analyze Code" 클릭
6. Webview가 `ANALYZE_CODE` 메시지 전송 (코드 포함)
7. Extension의 `analyzeCode()` 함수 실행 (Groq AI 호출)
8. `ANALYSIS_RESULT` 응답으로 수정된 코드 전송
9. Webview에 결과 표시
10. "Apply Fix" 클릭 시 `APPLY_FIX` 메시지 전송
11. Extension이 에디터의 코드 교체

## ⚡ 문제 해결

### 변경사항이 반영되지 않음

1. `npm run watch`가 실행 중인지 확인 (터미널에서 메시지 확인)
2. `out/` 폴더의 파일 타임스탬프 확인 (최신 시간이어야 함)
3. Extension Development Host에서 **Ctrl+R** 또는 `Developer: Reload Window` 실행

### "Cannot find module" 에러

```bash
# node_modules 재설치
npm install
npm run compile
```

### Webview가 응답하지 않음

- F12 (DevTools) 열기 → Console 탭에서 에러 확인
- Extension host 콘솔도 확인 (Output 탭 → "Git Going" 선택)

## 📦 재사용된 파일들

Chrome 확장과 웹 앱에서 재사용:
- ✅ `src/lib/architectEngine.ts` - 코드 분석 로직
- ✅ `src/lib/supabase.ts` - Supabase 통합
- ✅ 인증/권한 관리 로직

새로 작성된 파일:
- 🔨 `src/extension.ts` - VS Code 호스트 + Webview 관리
- 🔨 Inline HTML/JS webview (React 불필요)

## 🎨 커스터마이징

### Webview UI 변경

[extension.ts](src/extension.ts)의 `getWebviewContent()` 함수에서 HTML 수정:
```typescript
function getWebviewContent(): string {
    return `<!DOCTYPE html>...`;
}
```

Tailwind CSS로 스타일링되어 있음.

### 명령 추가

`package.json` → `contributes.commands` 추가:
```json
{
  "command": "git-going.newCommand",
  "title": "Git Going: New Command"
}
```

그 후 `extension.ts`에 핸들러 등록:
```typescript
context.subscriptions.push(
  vscode.commands.registerCommand('git-going.newCommand', async () => {
    // 구현
  })
);
```

## 📚 다음 단계

- [ ] React 기반 Webview 추가 (필요 시)
- [ ] 더 많은 분석 옵션 (성능, 보안, 스타일 등)
- [ ] Marketplace에 발행

## 📞 지원

문제 발생 시:
1. `npm run compile` 실행해 타입 오류 확인
2. Extension Host DevTools (F12) 콘솔 확인
3. Output 패널에서 로그 확인

---

**Git Going: Making Code Better, Faster** 🚀
