// GitLab API integration for MR Tracker
class GitLabAPI {
    constructor() {
        this.defaultBaseUrl = 'https://gitlab.com';
    }
    
    // Parse GitLab MR URL to extract project ID and MR ID
    parseMRUrl(url) {
        try {
            const urlObj = new URL(url);
            
            // Handle different GitLab URL formats:
            // https://gitlab.com/group/project/-/merge_requests/123
            // https://gitlab.example.com/group/subgroup/project/-/merge_requests/123
            
            const pathMatch = urlObj.pathname.match(/^\/(.+?)\/-\/merge_requests\/(\d+)/);
            
            if (!pathMatch) {
                return { success: false, error: 'Invalid GitLab MR URL format' };
            }
            
            const projectPath = pathMatch[1];
            const mrId = parseInt(pathMatch[2]);
            
            return {
                success: true,
                projectPath: projectPath,
                projectId: encodeURIComponent(projectPath), // Use path as ID for API
                mrId: mrId,
                instanceUrl: `${urlObj.protocol}//${urlObj.host}`
            };
        } catch (error) {
            return { success: false, error: 'Invalid URL format' };
        }
    }
    
    // Test connection with GitLab API
    async testConnection(accessToken, baseUrl = this.defaultBaseUrl) {
        try {
            console.log('Testing GitLab connection:', { baseUrl, hasToken: !!accessToken });
            
            const response = await fetch(`${baseUrl}/api/v4/user`, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            console.log('GitLab API response status:', response.status);
            
            if (!response.ok) {
                if (response.status === 401) {
                    throw new Error('Invalid access token - please check your token');
                } else if (response.status === 403) {
                    throw new Error('Access token missing required permissions (api, read_user, read_repository)');
                } else if (response.status === 404) {
                    throw new Error('GitLab instance not found - please check the URL');
                } else {
                    throw new Error(`GitLab API error: ${response.status} - ${response.statusText}`);
                }
            }
            
            const user = await response.json();
            console.log('GitLab user data retrieved successfully:', { username: user.username, id: user.id });
            return { success: true, user };
        } catch (error) {
            console.error('GitLab connection test failed:', error);
            return { success: false, error: error.message };
        }
    }
    
    // Get merge request details
    async getMergeRequest(projectId, mrId, accessToken, baseUrl = this.defaultBaseUrl) {
        try {
            // Fetch basic MR info
            const mrResponse = await fetch(`${baseUrl}/api/v4/projects/${projectId}/merge_requests/${mrId}`, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            if (!mrResponse.ok) {
                if (mrResponse.status === 404) {
                    throw new Error('Merge request not found');
                } else if (mrResponse.status === 401) {
                    throw new Error('Invalid access token');
                } else if (mrResponse.status === 403) {
                    throw new Error('Access denied - check token permissions');
                }
                throw new Error(`GitLab API error: ${mrResponse.status}`);
            }
            
            const mrData = await mrResponse.json();
            
            // Fetch approvals separately
            let approvals = { approvals_left: 0, approved_by: [] };
            try {
                const approvalsResponse = await fetch(`${baseUrl}/api/v4/projects/${projectId}/merge_requests/${mrId}/approvals`, {
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    }
                });
                
                if (approvalsResponse.ok) {
                    approvals = await approvalsResponse.json();
                }
            } catch (e) {
                console.warn('Could not fetch approvals:', e.message);
            }
            
            // Fetch pipeline status separately
            let pipeline = null;
            if (mrData.head_pipeline) {
                try {
                    const pipelineResponse = await fetch(`${baseUrl}/api/v4/projects/${projectId}/pipelines/${mrData.head_pipeline.id}`, {
                        headers: {
                            'Authorization': `Bearer ${accessToken}`,
                            'Content-Type': 'application/json'
                        }
                    });
                    
                    if (pipelineResponse.ok) {
                        pipeline = await pipelineResponse.json();
                    }
                } catch (e) {
                    console.warn('Could not fetch pipeline:', e.message);
                    pipeline = mrData.head_pipeline;
                }
            }
            
            // Combine all data
            const enrichedMrData = {
                ...mrData,
                approvals: approvals,
                pipeline: pipeline
            };
            
            return { success: true, mergeRequest: enrichedMrData };
        } catch (error) {
            console.error('Failed to fetch merge request:', error);
            return { success: false, error: error.message };
        }
    }
    
    // Get project details
    async getProject(projectId, accessToken, baseUrl = this.defaultBaseUrl) {
        try {
            const response = await fetch(`${baseUrl}/api/v4/projects/${projectId}`, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            if (!response.ok) {
                throw new Error(`Failed to fetch project: ${response.status}`);
            }
            
            const project = await response.json();
            return { success: true, project };
        } catch (error) {
            console.error('Failed to fetch project:', error);
            return { success: false, error: error.message };
        }
    }
    
    // Get user details by ID
    async getUser(userId, accessToken, baseUrl = this.defaultBaseUrl) {
        try {
            const response = await fetch(`${baseUrl}/api/v4/users/${userId}`, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            if (!response.ok) {
                throw new Error(`Failed to fetch user: ${response.status}`);
            }
            
            const user = await response.json();
            return { success: true, user };
        } catch (error) {
            console.error('Failed to fetch user:', error);
            return { success: false, error: error.message };
        }
    }
    
    // Format MR state for display
    formatMRState(state) {
        const stateMap = {
            'opened': { text: 'Open', class: 'open', icon: '🟢' },
            'closed': { text: 'Closed', class: 'closed', icon: '🔴' },
            'merged': { text: 'Merged', class: 'merged', icon: '✅' }
        };
        
        return stateMap[state] || { text: state, class: 'unknown', icon: '❓' };
    }
    
    // Format pipeline status for display
    formatPipelineStatus(status) {
        const statusMap = {
            'success': { text: 'Success', class: 'success', icon: '✅' },
            'failed': { text: 'Failed', class: 'failed', icon: '❌' },
            'running': { text: 'Running', class: 'running', icon: '🏃' },
            'pending': { text: 'Pending', class: 'pending', icon: '⏳' },
            'canceled': { text: 'Canceled', class: 'canceled', icon: '🚫' },
            'skipped': { text: 'Skipped', class: 'skipped', icon: '⏭️' },
            'created': { text: 'Created', class: 'created', icon: '🔨' }
        };
        
        return statusMap[status] || { text: status, class: 'unknown', icon: '❓' };
    }
    
    // Format time ago
    formatTimeAgo(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);
        
        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        
        return date.toLocaleDateString();
    }
    
    // Get approval status summary
    getApprovalStatusText(approvals) {
        if (!approvals || typeof approvals.approvals_left === 'undefined') {
            return 'Approval info unavailable';
        }
        
        const approved = approvals.approved_by ? approvals.approved_by.length : 0;
        const needed = approvals.approvals_left + approved;
        
        if (needed === 0) {
            return 'No approvals required';
        }
        
        if (approvals.approvals_left === 0) {
            return `✅ Fully approved (${approved}/${needed})`;
        }
        
        return `⏳ ${approved}/${needed} approvals (${approvals.approvals_left} more needed)`;
    }
    
    // Generate MR summary for display
    generateMRSummary(mrData) {
        const stateInfo = this.formatMRState(mrData.state);
        const pipelineInfo = mrData.pipeline ? this.formatPipelineStatus(mrData.pipeline.status) : null;
        const approvalInfo = this.getApprovalStatusText(mrData.approvals);
        const timeAgo = this.formatTimeAgo(mrData.updated_at);
        
        return {
            title: mrData.title,
            description: mrData.description,
            author: mrData.author,
            state: stateInfo,
            pipeline: pipelineInfo,
            approvals: approvalInfo,
            approvedBy: mrData.approvals?.approved_by || [],
            assignees: mrData.assignees || [],
            sourceBranch: mrData.source_branch,
            targetBranch: mrData.target_branch,
            url: mrData.web_url,
            updatedAt: timeAgo,
            createdAt: this.formatTimeAgo(mrData.created_at),
            mergedAt: mrData.merged_at ? this.formatTimeAgo(mrData.merged_at) : null
        };
    }
    
    // Validate GitLab instance URL
    validateInstanceUrl(url) {
        try {
            const urlObj = new URL(url);
            return urlObj.protocol === 'https:' || urlObj.protocol === 'http:';
        } catch (e) {
            return false;
        }
    }
    
    // Extract project name from URL for display
    getProjectDisplayName(projectPath) {
        const parts = projectPath.split('/');
        return parts[parts.length - 1]; // Return last part as project name
    }
}

// Export the API
window.GitLabAPI = new GitLabAPI();
console.log('GitLab API initialized successfully');