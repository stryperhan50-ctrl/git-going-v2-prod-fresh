# Git Going | AI Conflict Architect

Git Going ensures your collaborative coding is seamless and conflict-free. Built with AI-driven intelligence, it helps developers manage complex merges, analyze code health, and resolve conflicts across multiple platforms.

---

## 🚀 Key Features

- **AI Code Resolution**: Intelligent suggestions and auto-fixes for code conflicts using advanced LLMs (Groq SDK).
- **Multi-Platform Extensions**: Seamlessly integrated with **Google Chrome** and **VS Code**.
- **Real-time Monitoring**: (Architect Mode) Monitors file health and detects potential issues as you code.
- **Supabase Integration**: Robust backend for repository management, subscription handling, and conflict logging.
- **GitHub Synergy**: Direct integration with GitHub API (Octokit) for smooth commit and repository updates.

---

## 📂 Project Structure

```bash
git-going-v2/
├── chrome-extension/      # Chrome Extension source code (Vite-powered)
├── vscode-extension/      # VS Code Extension source code
├── supabase/              # Supabase Edge Functions & SQL Migrations
├── src/                   # Main Web Application (React + Vite)
├── public/                # Static assets
└── dist*/                 # Build outputs
```

---

## 🛠 Tech Stack

- **Core**: React 18, Vite, TypeScript
- **Styling**: TailwindCSS, Lucide Icons
- **Backend & Auth**: Supabase
- **AI Engine**: Groq SDK
- **Git Integration**: Octokit
- **Routing**: React Router 7

---

## ⚡ Getting Started

### Prerequisites

- Node.js & npm
- Supabase Project (URL & Anon Key)
- GitHub Personal Access Token (for Octokit)

### Setup

1. **Clone and Install**:
   ```bash
   git clone <repo-url>
   cd git-going-v2
   npm install
   ```

2. **Environment Configuration**:
   Create a `.env` file in the root based on `.env.example`:
   ```env
   VITE_SUPABASE_URL=your_supabase_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

3. **Run Web App**:
   ```bash
   npm run dev
   ```

---

## 🌍 Localization

Git Going is designed with global users in mind, featuring full support for:
- English
- Korean (한국어)

---

## 📄 License

© 2024 Soulnest. All Rights Reserved.
