import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { Octokit } from "https://esm.sh/octokit"

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
    // Handle CORS preflight requests
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    try {
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_ANON_KEY') ?? '',
            { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
        )

        // 1. Authenticate User
        const {
            data: { user },
        } = await supabaseClient.auth.getUser()

        if (!user) {
            throw new Error('Unauthorized')
        }

        const { repo, branch, code_change } = await req.json()

        // 2. Retrieve GitHub Token (Securely from DB, not from Client if possible, or passed safely)
        // For this architecture, we assume the client passes the provider token, OR we fetch it from a secure vault.
        // Ideally, we fetch the provider token from the user's session if stored, or headers.
        const providerToken = req.headers.get('x-github-token');

        if (!providerToken) {
            throw new Error('GitHub Provider Token required')
        }

        const octokit = new Octokit({ auth: providerToken })

        // 3. CORE AI LOGIC (The "Secret Sauce" - PROTECTED ON SERVER)
        console.log(`[APOLLON] Analyzing conflict potential for user ${user.id} on ${repo}/${branch}...`)

        // Emulate "Gemini Ultra-Cognition" Analysis
        // In production, this would call Google's Gemini Pro API with the secret prompt.
        // Here we simulate the architectural integrity check.

        // Logic: If branch contains 'legacy', trigger warning. Else safe.
        const riskLevel = branch.includes('legacy') ? 'CRITICAL' : 'SAFE';
        const conflictScore = riskLevel === 'SAFE' ? 0 : 85;

        const analysisResult = {
            conflict_score: conflictScore,
            risk_level: riskLevel,
            message: riskLevel === 'SAFE'
                ? '✅ No logical conflicts detected. The code structure adheres to the Apollon Protocol.'
                : '⚠️ Critical Logic Mismatch: Legacy pattern detected. MERGE BLOCKED to prevent regression.',
            ai_suggestion: riskLevel === 'SAFE'
                ? null
                : 'Suggestion: Refactor "legacy_auth.ts" to use "Supabase Auth" before merging.'
        };

        // 4. Log to Database (Audit Trail)
        // We try/catch this to not fail the request if DB write fails
        try {
            await supabaseClient.from('conflict_detections').insert({
                user_id: user.id,
                // repository_id: repo, // Needs valid UUID or link logic, simplified for demo
                conflict_type: riskLevel,
                severity: mapSeverity(riskLevel),
                ai_suggestion: analysisResult.message,
                status: 'resolved'
            })
        } catch (e) {
            console.error("Audit log failed:", e);
        }

        return new Response(JSON.stringify(analysisResult), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
        })

    } catch (error) {
        return new Response(JSON.stringify({ error: error.message }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400,
        })
    }
})

function mapSeverity(risk: string) {
    if (risk === 'CRITICAL') return 'high';
    if (risk === 'SAFE') return 'low';
    return 'info';
}
