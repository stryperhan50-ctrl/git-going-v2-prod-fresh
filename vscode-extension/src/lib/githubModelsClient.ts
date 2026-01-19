import * as vscode from 'vscode';
import * as https from 'https';
import { AnalysisResult } from './architectEngine';

/**
 * GitHub Models Client (Azure AI Backend)
 * 
 * This uses the user's GitHub Token to call GitHub Models API.
 * Rationale: 5,000 requests/day REST API quota + dedicated Model tokens.
 */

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

export class GitHubModelsClient {
    private static MODEL = "gpt-4o"; // Or "Llama-3-70b-Chat"
    private static ENDPOINT = "https://models.inference.ai.azure.com/chat/completions";

    public static async analyze(code: string, context: string, token: string): Promise<any> {
        if (!token) throw new Error("GitHub Token is required for AI analysis.");

        const systemPrompt = `
You are the 'GitHub Conflict Prevention Architect'. 
Return ONLY JSON. All 'reasoning', 'message', 'summary' fields MUST be in ENGLISH.
Add brief explanatory comments (e.g., // [Reasoning] ...) in the 'fixedCode'.

[Conflict Detection Priority]
0. **Authoritative Context**: Treat the 'Context' provided in the user prompt as the PRIMARY source of truth for existing tables, columns, and security standards.
1. **SQL Schema Integrity**: Detect column/table mismatches against the 'Context' (e.g., using 'p_name' when 'Context' defines 'full_name').
2. **Circular Dependencies**: Identify SQL table relationships that create deadlocks.
3. **RLS Security Mismatches**: Detect overlapping Row Level Security policies or logic collisions based on table definitions in 'Context'.
4. **Indentation & Integrity**: Identify code collapses or syntax errors.

Example Structure:
{
  "issues": [
    { "id": "1", "type": "conflict", "line": 5, "startColumn": 0, "endColumn": 20, "message": "SQL Schema Drift Detected", "reasoning": "This table references 'p_name' but the core profiles table uses 'full_name'.", "match": "p_name" }
  ],
  "fixedCode": "... source with fixes ..."
}
        `.trim();

        const userPrompt = `Analyze this code:\n\n${code}\n\nContext: ${context}`;

        const payload = {
            model: this.MODEL,
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ]
        };

        try {
            const { status, data } = await httpsRequest(this.ENDPOINT, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            }, JSON.stringify(payload));

            if (status !== 200) {
                console.error("[GitHubModels] API Error:", status, data);
                throw new Error(`GitHub AI Analysis failed (Status: ${status})`);
            }

            const content = data.choices?.[0]?.message?.content;
            if (!content) throw new Error("Empty response from GitHub AI.");

            // Extract JSON from potential markdown blocks
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            return JSON.parse(jsonMatch ? jsonMatch[0] : content);
        } catch (e) {
            console.error("[GitHubModels] Request Failed:", e);
            throw e;
        }
    }
}
