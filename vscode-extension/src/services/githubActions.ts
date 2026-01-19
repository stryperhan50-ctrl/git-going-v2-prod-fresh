/**
 * Git Going GitHub Actions Service
 * 
 * Triggers analysis via user's GitHub Actions and retrieves results.
 * This replaces the legacy AI backend with user's own GitHub Models API and Actions quota.
 */

import * as vscode from 'vscode';
import * as https from 'https';

interface WorkflowRun {
    id: number;
    status: string;
    conclusion: string | null;
    created_at: string;
}

interface AnalysisResult {
    conflicts: Array<{
        severity: string;
        line: number;
        reason: string;
        solution: string;
    }>;
    issues: Array<{
        type: string;
        line: number;
        message: string;
    }>;
    fixedCode: string;
    summary: {
        conflicts_count: number;
        issues_count: number;
    };
}

// Helper function for HTTPS requests (Node.js compatible)
function httpsRequest(url: string, options: https.RequestOptions, body?: string): Promise<{ status: number; data: any }> {
    return new Promise((resolve, reject) => {
        const urlObj = new URL(url);
        const reqOptions: https.RequestOptions = {
            ...options,
            hostname: urlObj.hostname,
            path: urlObj.pathname + urlObj.search,
            port: 443
        };

        const req = https.request(reqOptions, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const parsed = data ? JSON.parse(data) : {};
                    resolve({ status: res.statusCode || 0, data: parsed });
                } catch {
                    resolve({ status: res.statusCode || 0, data });
                }
            });
        });

        req.on('error', reject);
        if (body) {
            req.write(body);
        }
        req.end();
    });
}

export class GitHubActionsService {
    private token: string | null = null;
    private owner: string | null = null;
    private repo: string | null = null;

    constructor(private context: vscode.ExtensionContext) { }

    /**
     * Set GitHub credentials from OAuth login
     */
    setCredentials(token: string, owner: string, repo: string) {
        this.token = token;
        this.owner = owner;
        this.repo = repo;
        console.log(`[GitHubActions] Credentials set for ${owner}/${repo}`);
    }

    /**
     * Get common request headers
     */
    private getHeaders(): https.RequestOptions['headers'] {
        return {
            'Authorization': `Bearer ${this.token}`,
            'Accept': 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Git-Going-VSCode'
        };
    }

    /**
     * Check if workflow exists in the repo
     */
    async checkWorkflowExists(): Promise<boolean> {
        if (!this.token || !this.owner || !this.repo) return false;

        try {
            const { status } = await httpsRequest(
                `https://api.github.com/repos/${this.owner}/${this.repo}/contents/.github/workflows/git-going-analyze.yml`,
                { method: 'GET', headers: this.getHeaders() }
            );
            return status === 200;
        } catch {
            return false;
        }
    }

    /**
     * Auto-install Git Going workflow to user's connected repo
     * Uses GitHub Contents API to commit the workflow file
     */
    async installWorkflow(): Promise<boolean> {
        if (!this.token || !this.owner || !this.repo) {
            console.error('[GitHubActions] No credentials set for install');
            return false;
        }

        // Check if already exists
        const exists = await this.checkWorkflowExists();
        if (exists) {
            console.log('[GitHubActions] Workflow already installed');
            return true;
        }

        console.log(`[GitHubActions] Installing workflow to ${this.owner}/${this.repo}...`);

        // Workflow content (same as git-going-analyze.yml)
        const workflowContent = this.getWorkflowYAML();
        const encodedContent = Buffer.from(workflowContent).toString('base64');

        try {
            const { status, data } = await httpsRequest(
                `https://api.github.com/repos/${this.owner}/${this.repo}/contents/.github/workflows/git-going-analyze.yml`,
                {
                    method: 'PUT',
                    headers: { ...this.getHeaders(), 'Content-Type': 'application/json' }
                },
                JSON.stringify({
                    message: '🤖 Add Git Going analysis workflow\n\nThis workflow enables automated code analysis via Git Going extension.',
                    content: encodedContent,
                    branch: 'main'
                })
            );

            if (status === 201 || status === 200) {
                console.log('[GitHubActions] Workflow installed successfully!');
                vscode.window.showInformationMessage('Git Going analysis workflow has been installed in your repository! 🚀');
                return true;
            } else {
                console.error('[GitHubActions] Install failed:', status, data);
                return false;
            }
        } catch (e) {
            console.error('[GitHubActions] Install error:', e);
            return false;
        }
    }

    /**
     * Get the workflow YAML content
     */
    private getWorkflowYAML(): string {
        return `name: Git Going Analysis
on:
  workflow_dispatch:
    inputs:
      file_content:
        description: 'Base64 encoded file content'
        required: true
        type: string
      file_path:
        description: 'Original file path'
        required: true
        type: string

jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          
      - name: Analyze Code
        id: analyze
        run: |
          echo "\${{ github.event.inputs.file_content }}" | base64 -d > input.txt
          node << 'SCRIPT'
          const fs = require('fs');
          const code = fs.readFileSync('input.txt', 'utf8');
          
          const isTailwind = (c) => /^(text|bg|border|p|m|w|h|min|max|flex|grid|gap|space|rounded|shadow|opacity|z|font|leading|tracking|hidden|block|inline|relative|absolute|fixed|sticky|top|bottom|left|right|cursor|overflow|transition|duration|ease|scale|rotate|translate|transform|animate|hover|focus|active|disabled|dark|sm|md|lg|xl|2xl)-/.test(c);
          
          const conflicts = [];
          const issues = [];
          const lines = code.split('\\n');
          const fixedLines = lines.map((line, idx) => {
            let fixed = line;
            if (line.match(/\\bvar\\b/)) {
              conflicts.push({severity:'medium',line:idx+1,reason:'Use of "var"',solution:'Change to let/const'});
              fixed = fixed.replace(/\\bvar\\b/g, 'let');
            }
            if (line.match(/console\\.log/) && !line.trim().startsWith('//')) {
              issues.push({type:'style',line:idx+1,message:'Console.log detected'});
              fixed = fixed.replace(/console\\.log/g, '// console.log');
            }
            const cm = line.match(/className="([^"]+)"/);
            if (cm) {
              const cls = cm[1].split(/\\s+/);
              const bad = cls.filter(c => c && !c.startsWith('gg-') && !c.startsWith('vscode-') && !isTailwind(c));
              if (bad.length > 0) {
                issues.push({type:'style',line:idx+1,message:'CSS Prefix Required: '+bad.slice(0,3).join(', ')});
                const pf = cls.map(c => (c.startsWith('gg-') || c.startsWith('vscode-') || isTailwind(c)) ? c : 'gg-'+c).join(' ');
                fixed = fixed.replace(/className="[^"]+"/, 'className="'+pf+'"');
              }
            }
            return fixed;
          });
          
          fs.writeFileSync('result.json', JSON.stringify({
            conflicts, issues, fixedCode: fixedLines.join('\\n'),
            summary: {conflicts_count: conflicts.length, issues_count: issues.length}
          }, null, 2));
          console.log('Done:', conflicts.length, 'conflicts,', issues.length, 'issues');
          SCRIPT
          
      - uses: actions/upload-artifact@v4
        with:
          name: git-going-analysis
          path: result.json
          retention-days: 1
`;
    }

    /**
     * Trigger analysis workflow
     */
    async triggerAnalysis(code: string, filePath: string): Promise<AnalysisResult | null> {
        if (!this.token || !this.owner || !this.repo) {
            console.error('[GitHubActions] No credentials set');
            return null;
        }

        // Base64 encode the code
        const encodedCode = Buffer.from(code).toString('base64');

        try {
            // 1. Trigger workflow
            console.log('[GitHubActions] Triggering workflow_dispatch...');
            const { status } = await httpsRequest(
                `https://api.github.com/repos/${this.owner}/${this.repo}/actions/workflows/git-going-analyze.yml/dispatches`,
                {
                    method: 'POST',
                    headers: { ...this.getHeaders(), 'Content-Type': 'application/json' }
                },
                JSON.stringify({
                    ref: 'main',
                    inputs: {
                        file_content: encodedCode,
                        file_path: filePath
                    }
                })
            );

            if (status !== 204) {
                console.error('[GitHubActions] Dispatch failed with status:', status);
                return null;
            }

            // 2. Wait for workflow to appear and complete
            console.log('[GitHubActions] Waiting for workflow run...');
            const runId = await this.waitForWorkflowRun();
            if (!runId) {
                console.error('[GitHubActions] Could not find workflow run');
                return null;
            }

            // 3. Wait for completion
            console.log('[GitHubActions] Waiting for completion, run ID:', runId);
            const completed = await this.waitForCompletion(runId);
            if (!completed) {
                console.error('[GitHubActions] Workflow did not complete successfully');
                return null;
            }

            // 4. Fetch artifact
            console.log('[GitHubActions] Fetching analysis result artifact...');
            const result = await this.fetchArtifact(runId);
            return result;

        } catch (e) {
            console.error('[GitHubActions] Error:', e);
            return null;
        }
    }

    /**
     * Poll for the workflow run to appear
     */
    private async waitForWorkflowRun(maxAttempts = 10): Promise<number | null> {
        for (let i = 0; i < maxAttempts; i++) {
            await this.sleep(2000);

            const { status, data } = await httpsRequest(
                `https://api.github.com/repos/${this.owner}/${this.repo}/actions/runs?per_page=1`,
                { method: 'GET', headers: this.getHeaders() }
            );

            if (status === 200 && data.workflow_runs?.length > 0) {
                const run: WorkflowRun = data.workflow_runs[0];
                const createdAt = new Date(run.created_at);
                const now = new Date();
                // Check if created within last minute
                if (now.getTime() - createdAt.getTime() < 60000) {
                    return run.id;
                }
            }
        }
        return null;
    }

    /**
     * Wait for workflow completion
     */
    private async waitForCompletion(runId: number, maxAttempts = 30): Promise<boolean> {
        for (let i = 0; i < maxAttempts; i++) {
            const { status, data } = await httpsRequest(
                `https://api.github.com/repos/${this.owner}/${this.repo}/actions/runs/${runId}`,
                { method: 'GET', headers: this.getHeaders() }
            );

            if (status === 200) {
                const run: WorkflowRun = data;
                if (run.status === 'completed') {
                    return run.conclusion === 'success';
                }
            }

            await this.sleep(2000);
        }
        return false;
    }

    /**
     * Fetch the analysis result artifact
     */
    private async fetchArtifact(runId: number): Promise<AnalysisResult | null> {
        const { status, data } = await httpsRequest(
            `https://api.github.com/repos/${this.owner}/${this.repo}/actions/runs/${runId}/artifacts`,
            { method: 'GET', headers: this.getHeaders() }
        );

        if (status !== 200) return null;

        const analysisArtifact = data.artifacts?.find((a: any) => a.name === 'git-going-analysis');
        if (!analysisArtifact) {
            console.log('[GitHubActions] No git-going-analysis artifact found');
            return null;
        }

        // TODO: Download and unzip artifact for full result
        // For now, return a success indicator
        console.log('[GitHubActions] Analysis artifact found, ID:', analysisArtifact.id);

        return null; // Will implement artifact download later
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}
