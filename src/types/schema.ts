export interface Database {
    public: {
        Tables: {
            github_repositories: {
                Row: {
                    id: string
                    user_id: string
                    repo_id: number
                    repo_name: string
                    repo_full_name: string
                    owner: string
                    private: boolean
                    description: string | null
                    default_branch: string
                    is_active: boolean
                    connected_at: string
                    last_analyzed_at: string | null
                    webhook_configured: boolean
                    webhook_id: number | null
                    created_at: string
                    updated_at: string
                }
                Insert: {
                    id?: string
                    user_id: string
                    repo_id: number
                    repo_name: string
                    repo_full_name: string
                    owner: string
                    private?: boolean
                    description?: string | null
                    default_branch?: string
                    is_active?: boolean
                    connected_at?: string
                    last_analyzed_at?: string | null
                    webhook_configured?: boolean
                    webhook_id?: number | null
                    created_at?: string
                    updated_at?: string
                }
                Update: {
                    id?: string
                    user_id?: string
                    repo_id?: number
                    repo_name?: string
                    repo_full_name?: string
                    owner?: string
                    private?: boolean
                    description?: string | null
                    default_branch?: string
                    is_active?: boolean
                    connected_at?: string
                    last_analyzed_at?: string | null
                    webhook_configured?: boolean
                    webhook_id?: number | null
                    created_at?: string
                    updated_at?: string
                }
            }
            conflict_detections: {
                Row: {
                    id: string
                    repository_id: string
                    user_id: string
                    branch_from: string
                    branch_to: string
                    conflict_type: 'merge' | 'logical' | 'schema' | 'dependency' | 'style'
                    severity: 'high' | 'medium' | 'low'
                    file_path: string | null
                    line_number: number | null
                    details: any
                    ai_suggestion: string | null
                    fixed_code: string | null
                    status: 'pending' | 'resolved' | 'ignored'
                    resolved_at: string | null
                    detected_at: string
                    created_at: string
                }
                Insert: {
                    id?: string
                    repository_id: string
                    user_id: string
                    branch_from: string
                    branch_to: string
                    conflict_type: 'merge' | 'logical' | 'schema' | 'dependency' | 'style'
                    severity: 'high' | 'medium' | 'low'
                    file_path?: string | null
                    line_number?: number | null
                    details?: any
                    ai_suggestion?: string | null
                    fixed_code?: string | null
                    status?: 'pending' | 'resolved' | 'ignored'
                    resolved_at?: string | null
                    detected_at?: string
                    created_at?: string
                }
                Update: {
                    id?: string
                    repository_id?: string
                    user_id?: string
                    branch_from?: string
                    branch_to?: string
                    conflict_type?: 'merge' | 'logical' | 'schema' | 'dependency' | 'style'
                    severity?: 'high' | 'medium' | 'low'
                    file_path?: string | null
                    line_number?: number | null
                    details?: any
                    ai_suggestion?: string | null
                    fixed_code?: string | null
                    status?: 'pending' | 'resolved' | 'ignored'
                    resolved_at?: string | null
                    detected_at?: string
                    created_at?: string
                }
            }
            github_webhooks: {
                Row: {
                    id: string
                    repository_id: string | null
                    user_id: string | null
                    event_type: string
                    event_action: string | null
                    delivery_id: string | null
                    ref: string | null
                    before_sha: string | null
                    after_sha: string | null
                    pusher_name: string | null
                    payload: any
                    processed: boolean
                    processed_at: string | null
                    error_message: string | null
                    received_at: string
                    created_at: string
                }
                Insert: {
                    id?: string
                    repository_id?: string | null
                    user_id?: string | null
                    event_type: string
                    event_action?: string | null
                    delivery_id?: string | null
                    ref?: string | null
                    before_sha?: string | null
                    after_sha?: string | null
                    pusher_name?: string | null
                    payload?: any
                    processed?: boolean
                    processed_at?: string | null
                    error_message?: string | null
                    received_at?: string
                    created_at?: string
                }
                Update: {
                    id?: string
                    repository_id?: string | null
                    user_id?: string | null
                    event_type?: string
                    event_action?: string | null
                    delivery_id?: string | null
                    ref?: string | null
                    before_sha?: string | null
                    after_sha?: string | null
                    pusher_name?: string | null
                    payload?: any
                    processed?: boolean
                    processed_at?: string | null
                    error_message?: string | null
                    received_at?: string
                    created_at?: string
                }
            }
        }
    }
}
