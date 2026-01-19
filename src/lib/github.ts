import { Octokit } from 'octokit';
import { supabase } from './supabase';
import { Database } from '../types/schema';

type Repository = Database['public']['Tables']['github_repositories']['Row'];
type NewRepository = Database['public']['Tables']['github_repositories']['Insert'];

export class GitHubService {
    private octokit: Octokit | null = null;
    private token: string | null = null;

    constructor(providerToken?: string) {
        if (providerToken) {
            this.octokit = new Octokit({ auth: providerToken });
            this.token = providerToken;
        }
    }

    static async create() {
        if (!supabase) throw new Error('Supabase client not initialized.');
        const { data: { session } } = await supabase.auth.getSession();
        const providerToken = session?.provider_token ?? undefined;

        if (!providerToken) {
            throw new Error('GITHUB_TOKEN_MISSING');
        }

        return new GitHubService(providerToken);
    }

    async getUserRepositories() {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.repos.listForAuthenticatedUser({
                sort: 'updated',
                direction: 'desc',
                per_page: 100
            });
            return data;
        } catch (error) {
            console.error('Error loading GitHub repository list:', error);
            throw error;
        }
    }

    async getLinkedRepositories(): Promise<Repository[]> {
        if (!supabase) throw new Error('Supabase client not initialized.');
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('Authenticated user not found.');

        const { data, error } = await supabase
            .from('github_repositories')
            .select('*')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false });

        if (error) throw error;
        return data as Repository[];
    }

    async linkRepository(repo: any): Promise<Repository> {
        if (!supabase) throw new Error('Supabase client not initialized.');
        const { data: { user } = {} } = await supabase.auth.getUser();
        if (!user) throw new Error('Authenticated user not found.');

        const newRepo: NewRepository = {
            user_id: user.id,
            repo_id: repo.id,
            repo_name: repo.name,
            repo_full_name: repo.full_name,
            owner: repo.owner.login,
            private: repo.private,
            description: repo.description,
            default_branch: repo.default_branch,
            is_active: true,
            connected_at: new Date().toISOString(),
        };

        const { data, error } = await supabase
            .from('github_repositories')
            .insert(newRepo)
            .select()
            .single();

        if (error) {
            if (error.code === '23505') {
                throw new Error('This repository is already linked.');
            }
            throw error;
        }
        return data as Repository;
    }

    async unlinkRepository(id: string) {
        if (!supabase) throw new Error('Supabase client not initialized');
        const { error } = await supabase
            .from('github_repositories')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }

    async getRepoContents(owner: string, repo: string, path: string = '') {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.repos.getContent({
                owner,
                repo,
                path,
            });
            return Array.isArray(data) ? data : [data];
        } catch (error) {
            console.error('Error fetching repo contents:', error);
            throw error;
        }
    }

    async getPullRequests(owner: string, repo: string) {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.pulls.list({
                owner,
                repo,
                state: 'open',
                sort: 'updated',
                direction: 'desc',
                per_page: 5,
            });
            return data;
        } catch (error) {
            console.error('Error fetching pull requests:', error);
            throw error;
        }
    }

    async getBranches(owner: string, repo: string) {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.repos.listBranches({
                owner,
                repo,
                per_page: 100
            });
            return data;
        } catch (error) {
            console.error('Error fetching branches:', error);
            throw error;
        }
    }

    async compareBranches(owner: string, repo: string, base: string, head: string) {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.repos.compareCommits({
                owner,
                repo,
                base,
                head,
            });
            return data;
        } catch (error) {
            console.error('Error comparing branches:', error);
            throw error;
        }
    }

    async mergeBranches(owner: string, repo: string, base: string, head: string, commit_message?: string) {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.repos.merge({
                owner,
                repo,
                base,
                head,
                commit_message
            });
            return data;
        } catch (error) {
            console.error('Error merging branches:', error);
            throw error;
        }
    }

    async commitChanges(owner: string, repo: string, branch: string, files: { path: string; content: string }[], message: string) {
        const octokit = this.octokit;
        if (!octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            // 1. Get current commit SHA
            const { data: refData } = await octokit.rest.git.getRef({
                owner,
                repo,
                ref: `heads/${branch}`,
            });
            const latestCommitSha = refData.object.sha;

            // 2. Create blobs for each file
            const treeItems = await Promise.all(
                files.map(async (file) => {
                    const { data: blobData } = await octokit.rest.git.createBlob({
                        owner,
                        repo,
                        content: file.content,
                        encoding: 'utf-8',
                    });
                    return {
                        path: file.path,
                        mode: '100644', // File mode
                        type: 'blob',
                        sha: blobData.sha,
                    } as const;
                })
            );

            // 3. Create a new tree
            const { data: treeData } = await octokit.rest.git.createTree({
                owner,
                repo,
                base_tree: latestCommitSha,
                tree: treeItems,
            });

            // 4. Create a new commit
            const { data: commitData } = await octokit.rest.git.createCommit({
                owner,
                repo,
                message,
                tree: treeData.sha,
                parents: [latestCommitSha],
            });

            // 5. Update the reference
            await octokit.rest.git.updateRef({
                owner,
                repo,
                ref: `heads/${branch}`,
                sha: commitData.sha,
            });

            return commitData;
        } catch (error) {
            console.error('Error committing changes:', error);
            throw error;
        }
    }

    async createBranch(owner: string, repo: string, baseBranch: string, newBranch: string) {
        if (!this.octokit) throw new Error('GitHub access token not found.');

        try {
            // Get the SHA of the base branch
            const { data: refData } = await this.octokit.rest.git.getRef({
                owner,
                repo,
                ref: `heads/${baseBranch}`,
            });
            const sha = refData.object.sha;

            // Create new reference
            const { data } = await this.octokit.rest.git.createRef({
                owner,
                repo,
                ref: `refs/heads/${newBranch}`,
                sha,
            });
            return data;
        } catch (error) {
            console.error('Error creating branch:', error);
            throw error;
        }
    }

    async createPullRequest(owner: string, repo: string, title: string, body: string, head: string, base: string) {
        if (!this.octokit) throw new Error('GitHub access token not found.');

        try {
            const { data } = await this.octokit.rest.pulls.create({
                owner,
                repo,
                title,
                body,
                head,
                base,
            });
            return data;
        } catch (error) {
            console.error('Error creating pull request:', error);
            throw error;
        }
    }

    async getFileContent(owner: string, repo: string, path: string) {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.repos.getContent({
                owner,
                repo,
                path,
            });

            if ('content' in data && Array.isArray(data) === false) {
                // Better Base64 to UTF-8 decoding
                return decodeURIComponent(escape(atob(data.content.replace(/\s/g, ''))));
            }
            throw new Error('Not a file');
        } catch (error) {
            console.error('Error fetching file content:', error);
            throw error;
        }
    }

    async getPullRequestFiles(owner: string, repo: string, prNumber: number) {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.pulls.listFiles({
                owner,
                repo,
                pull_number: prNumber,
                per_page: 100, // Limit to 100 files for now
            });
            return data;
        } catch (error) {
            console.error('Error fetching PR files:', error);
            throw error;
        }
    }

    async getRawContent(url: string) {
        if (!this.octokit) throw new Error('GitHub access token not found.');
        try {
            // Fetch raw content using the authenticated Octokit request
            // We use 'request' for arbitrary URLs if needed, but for PR files 'raw_url' is usually public if repo is public.
            // For private repos, we need to use the API to get the blob.

            // Note: The 'raw_url' provided by GitHub API usually contains a token or accessible link for public.
            // But for a cleaner approach with authentication, let's fetch the blob if we have the sha, or fetch the url with auth header.

            const headers: Record<string, string> = {};
            if (this.token) {
                headers['Authorization'] = `token ${this.token}`;
            }

            const response = await fetch(url, { headers });

            // Alternative: Use octokit.request('GET ' + url) if it's an API url.
            // Ideally we use getBlob if we have the SHA.

            return await response.text();
        } catch (error) {
            console.error("Failed to fetch raw content", error);
            return "";
        }
    }


    async updateRepository(owner: string, repo: string, data: { private?: boolean; description?: string }) {
        if (!this.octokit) throw new Error('GitHub access token not found.');

        try {
            const { data: updatedRepo } = await this.octokit.rest.repos.update({
                owner,
                repo,
                ...data,
            });
            return updatedRepo;
        } catch (error) {
            console.error('Error updating repository:', error);
            throw error;
        }
    }

    async createRepository(name: string, description: string = '', isPrivate: boolean = false) {
        if (!this.octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            const { data } = await this.octokit.rest.repos.createForAuthenticatedUser({
                name,
                description,
                private: isPrivate,
                auto_init: false // We will push the first commit ourselves
            });
            return data;
        } catch (error: any) {
            console.error('Error creating repository:', error);
            
            // Extract and provide user-friendly error messages
            let errorMessage = 'Failed to create repository';
            if (error.response?.data?.message) {
                const message = error.response.data.message;
                if (message.includes('already exists')) {
                    errorMessage = `Repository "${name}" already exists. Please choose a different name.`;
                } else if (message.includes('Validation Failed')) {
                    errorMessage = `Invalid repository name "${name}". Repository names can only contain letters, numbers, hyphens, and underscores.`;
                } else {
                    errorMessage = message;
                }
            } else if (error.message) {
                errorMessage = error.message;
            }
            
            throw new Error(errorMessage);
        }
    }

    async getInitialCommit(owner: string, repo: string, files: { path: string; content: string }[], message: string) {
        const octokit = this.octokit;
        if (!octokit) throw new Error('GitHub access token not found. Please log in again.');

        try {
            // Since it's a new repo, we can use the high-level put content API for the first file
            // This will create the branch (main) automatically.
            const results = await Promise.all(
                files.map(file =>
                    octokit.rest.repos.createOrUpdateFileContents({
                        owner,
                        repo,
                        path: file.path,
                        message,
                        content: btoa(unescape(encodeURIComponent(file.content))),
                        branch: 'main'
                    })
                )
            );
            return results[0].data;
        } catch (error) {
            console.error('Error creating initial commit:', error);
            throw error;
        }
    }

    async getUserActivity() {
        if (!this.octokit) throw new Error('GitHub access token not found.');
        try {
            const { data: { login } } = await this.octokit.rest.users.getAuthenticated();
            const { data: events } = await this.octokit.rest.activity.listPublicEventsForUser({
                username: login,
                per_page: 20
            });
            return events;
        } catch (error) {
            console.error('Error fetching user activity:', error);
            return [];
        }
    }

    async getUserStats() {
        if (!this.octokit) throw new Error('GitHub access token not found.');
        try {
            const { data: user } = await this.octokit.rest.users.getAuthenticated();
            const { data: repos } = await this.octokit.rest.repos.listForAuthenticatedUser({
                per_page: 1,
                sort: 'updated'
            });

            // Get count of linked projects from Supabase
            const linked = await this.getLinkedRepositories();

            return {
                public_repos: user.public_repos,
                total_private_repos: user.total_private_repos,
                linked_count: linked.length,
                followers: user.followers,
                following: user.following,
                avatar_url: user.avatar_url,
                login: user.login
            };
        } catch (error) {
            console.error('Error fetching user stats:', error);
            throw error;
        }
    }

    // Placeholder for future webhook implementation
    async setupWebhook(_repoName: string, _owner: string) {
        // TODO: Implement webhook creation logic
    }
}
