// Session script for GitLab MR Tracker
let currentSessionId = null;
let currentSession = null;
let mergeRequests = [];
let refreshInterval = null;

function sessionPageInit() {
    console.log('Session page loaded');
    
    // Get session ID from URL
    const urlParams = new URLSearchParams(window.location.search);
    currentSessionId = urlParams.get('id');
    
    if (!currentSessionId) {
        showNotification('No session ID provided', 'error');
        setTimeout(() => window.location.href = 'index.html', 2000);
        return;
    }
    
    // Check authentication first
    if (!window.FirebaseAPI.checkExistingSession()) {
        // Store session URL for redirect after sign-in
        sessionStorage.setItem('redirectAfterSignIn', window.location.href);
        window.location.href = 'index.html';
        return;
    }
    
    // Initialize session
    initializeSession();
    
    // Setup all handlers
    setupSessionHandlers();
    setupUserButton();
    setupThemeCustomizer();
    
    // Start auto-refresh for MR data
    startAutoRefresh();
}

// This script is loaded dynamically after DOMContentLoaded has already fired,
// so we must run immediately rather than waiting for the event.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', sessionPageInit);
} else {
    sessionPageInit();
}

async function initializeSession() {
    showNotification('Loading session...', 'info');
    
    const result = await window.FirebaseAPI.getSession(currentSessionId);
    
    if (!result.success) {
        if (result.error.includes('not found')) {
            showNotification('Session not found', 'error');
        } else {
            showNotification('Error loading session: ' + result.error, 'error');
        }
        setTimeout(() => window.location.href = 'index.html', 3000);
        return;
    }
    
    currentSession = result.session;
    
    // Check if user has access
    const currentUser = window.FirebaseAPI.currentUser();
    const isAuthorized = (currentSession.authorizedUsers || []).includes(currentUser.uid);
    
    if (!isAuthorized) {
        // Check if there's already a pending access request
        const pendingRequest = (currentSession.accessRequests || []).find(
            req => req.userId === currentUser.uid && req.status === 'pending'
        );
        if (pendingRequest) {
            showWaitingPage();
            return;
        }
        showAccessRequestModal();
        return;
    }
    
    // User has access, display session
    displaySessionInfo();
    loadMergeRequests();
    
    showNotification('Session loaded successfully', 'success');
}

function displaySessionInfo() {
    // Update session title and info
    const titleEl = document.getElementById('sessionTitle');
    if (titleEl) titleEl.textContent = currentSession.title || 'Untitled Session';

    const creatorVal = currentSession.creator || '';
    const creatorNameEl = document.getElementById('creatorName');
    if (creatorNameEl) creatorNameEl.textContent = creatorVal;
    const creatorCellEl = document.getElementById('sessionCreatorCell');
    if (creatorCellEl) creatorCellEl.textContent = creatorVal;
    
    // Update description
    const descriptionElement = document.getElementById('sessionDescription');
    if (descriptionElement) {
        if (currentSession.description) {
            descriptionElement.textContent = currentSession.description;
        } else {
            descriptionElement.style.display = 'none';
        }
    }
    
    // Update creation date
    const createdCellEl = document.getElementById('sessionCreatedCell');
    if (createdCellEl && currentSession.createdAt) {
        try {
            const createdDate = currentSession.createdAt.toDate
                ? new Date(currentSession.createdAt.toDate()).toLocaleString()
                : new Date(currentSession.createdAt).toLocaleString();
            createdCellEl.textContent = createdDate;
        } catch (e) {
            createdCellEl.textContent = '';
        }
    }
    
    // Update authorized users list
    displayAuthorizedUsers();
    
    // Update access requests count
    updateAccessRequestsCount();
    
    // Show user interface
    showUserInterface();
}

async function displayAuthorizedUsers() {
    const authorizedUsersList = document.getElementById('authorizedUsersList');
    if (!authorizedUsersList) return;
    
    authorizedUsersList.innerHTML = '<div class="loading">Loading users...</div>';
    
    const authorizedUsers = currentSession.authorizedUsers || [];
    if (authorizedUsers.length === 0) {
        authorizedUsersList.innerHTML = '<div class="no-users">No authorized users</div>';
        return;
    }

    const userElements = [];
    for (const userId of authorizedUsers) {
        const userProfile = await window.FirebaseAPI.getUserProfile(userId);
        const isCreator = currentSession.creatorId === userId;
        const displayName = userProfile
            ? escapeHtml(userProfile.username || userProfile.displayName || 'Unknown')
            : 'Unknown';
        userElements.push(`
            <div class="user-item">
                <div class="user-name">${displayName}</div>
                <div class="user-role ${isCreator ? 'creator' : 'member'}">${isCreator ? 'Creator' : 'Member'}</div>
            </div>
        `);
    }
    
    authorizedUsersList.innerHTML = userElements.join('') || '<div class="no-users">No authorized users</div>';
}

function updateAccessRequestsCount() {
    const requestCount = document.getElementById('requestCount');
    const requestsBtn = document.getElementById('requestsBtn');
    
    const pendingCount = (currentSession.accessRequests || []).filter(req => req.status === 'pending').length;
    
    if (requestCount) {
        requestCount.textContent = pendingCount;
    }
    
    if (requestsBtn) {
        const currentUser = window.FirebaseAPI.currentUser();
        const isCreator = currentSession.creatorId === currentUser.uid;
        requestsBtn.style.display = isCreator ? 'block' : 'none';
    }
}

function showWaitingPage() {
    const mainContent = document.querySelector('.main-content');
    if (mainContent) {
        mainContent.innerHTML = `
            <div class="waiting-container">
                <div class="waiting-content">
                    <h2>⏳ Waiting for Approval</h2>
                    <p>Your access request has been sent to the session creator.</p>
                    <p>Please wait for the creator to approve your request.</p>
                    <div class="waiting-spinner"></div>
                    <p><em>This page will automatically update when approved.</em></p>
                    <button onclick="window.location.reload()" class="refresh-btn">🔄 Check Status</button>
                    <button onclick="window.location.href='index.html'" class="cancel-btn">🏠 Go Home</button>
                </div>
            </div>
        `;
    }
    startApprovalPolling();
}

function startApprovalPolling() {
    const pollInterval = setInterval(async () => {
        try {
            const result = await window.FirebaseAPI.getSession(currentSessionId);
            if (result.success) {
                const currentUser = window.FirebaseAPI.currentUser();
                if ((result.session.authorizedUsers || []).includes(currentUser.uid)) {
                    clearInterval(pollInterval);
                    window.location.reload();
                }
            }
        } catch (e) { /* ignore polling errors */ }
    }, 5000);
    // Stop polling after 15 minutes
    setTimeout(() => clearInterval(pollInterval), 900000);
}

function setupSessionHandlers() {
    // Share button
    const shareBtn = document.getElementById('shareBtn');
    if (shareBtn) {
        shareBtn.addEventListener('click', shareSession);
    }
    
    // Access requests button
    const requestsBtn = document.getElementById('requestsBtn');
    if (requestsBtn) {
        requestsBtn.addEventListener('click', showAccessRequestsModal);
    }
    
    // Refresh all MRs button
    const refreshAllBtn = document.getElementById('refreshAllBtn');
    if (refreshAllBtn) {
        refreshAllBtn.addEventListener('click', refreshAllMRs);
    }
    
    // Add new MR button
    const addNewMRBtn = document.getElementById('addNewMRBtn');
    if (addNewMRBtn) {
        addNewMRBtn.addEventListener('click', showAddMRModal);
    }
    
    // Add MR form
    const addMRForm = document.getElementById('addMRForm');
    if (addMRForm) {
        addMRForm.addEventListener('submit', handleAddMR);
    }
    
    // Modal close handlers
    setupModalHandlers();
}

function setupModalHandlers() {
    // Access request modal
    const accessModal = document.getElementById('accessRequestModal');
    const closeAccessModal = document.getElementById('closeAccessModal');
    const closeAccessModal2 = document.getElementById('closeAccessModal2');
    const sendAccessRequestBtn = document.getElementById('sendAccessRequestBtn');
    
    if (closeAccessModal) {
        closeAccessModal.addEventListener('click', () => {
            window.location.href = 'index.html';
        });
    }
    
    if (closeAccessModal2) {
        closeAccessModal2.addEventListener('click', () => {
            window.location.href = 'index.html';
        });
    }
    
    if (sendAccessRequestBtn) {
        sendAccessRequestBtn.addEventListener('click', sendAccessRequest);
    }
    
    // Access requests modal
    const requestsModal = document.getElementById('requestsModal');
    const closeRequestsModal = document.getElementById('closeRequestsModal');
    
    if (closeRequestsModal) {
        closeRequestsModal.addEventListener('click', () => {
            requestsModal.style.display = 'none';
        });
    }
    
    // Add MR modal
    const addMRModal = document.getElementById('addMRModal');
    const closeMRModal = document.getElementById('closeMRModal');
    const cancelAddMR = document.getElementById('cancelAddMR');
    
    if (closeMRModal) {
        closeMRModal.addEventListener('click', () => {
            addMRModal.style.display = 'none';
        });
    }
    
    if (cancelAddMR) {
        cancelAddMR.addEventListener('click', () => {
            addMRModal.style.display = 'none';
        });
    }
    
    // MR details modal
    const mrDetailsModal = document.getElementById('mrDetailsModal');
    const closeMRDetailsModal = document.getElementById('closeMRDetailsModal');
    
    if (closeMRDetailsModal) {
        closeMRDetailsModal.addEventListener('click', () => {
            mrDetailsModal.style.display = 'none';
        });
    }
    
    // Close modals when clicking outside
    window.addEventListener('click', (event) => {
        if (event.target === accessModal) {
            window.location.href = 'index.html';
        }
        if (event.target === requestsModal) {
            requestsModal.style.display = 'none';
        }
        if (event.target === addMRModal) {
            addMRModal.style.display = 'none';
        }
        if (event.target === mrDetailsModal) {
            mrDetailsModal.style.display = 'none';
        }
    });
}

function setupUserButton() {
    const userProfileBtn = document.getElementById('userProfileBtn');
    const userDropdown = document.getElementById('userDropdown');
    const gitlabTokenBtn = document.getElementById('gitlabTokenBtn');
    const signOutBtn = document.getElementById('signOutBtn');
    const backToHomeBtn = document.getElementById('backToHomeBtn');
    
    // Toggle dropdown
    if (userProfileBtn && userDropdown) {
        userProfileBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            userDropdown.classList.toggle('show');
        });
        
        // Close dropdown when clicking outside
        document.addEventListener('click', () => {
            userDropdown.classList.remove('show');
        });
        
        userDropdown.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }
    
    // Back to home
    if (backToHomeBtn) {
        backToHomeBtn.addEventListener('click', () => {
            window.location.href = 'index.html';
            userDropdown.classList.remove('show');
        });
    }
    
    // GitLab token management
    if (gitlabTokenBtn) {
        gitlabTokenBtn.addEventListener('click', () => {
            showGitLabTokenModal();
            userDropdown.classList.remove('show');
        });
    }
    
    // Sign out
    if (signOutBtn) {
        signOutBtn.addEventListener('click', async () => {
            const result = await window.FirebaseAPI.signOutUser();
            if (result.success) {
                window.location.href = 'index.html';
            } else {
                showNotification('Error signing out: ' + result.error, 'error');
            }
            userDropdown.classList.remove('show');
        });
    }
    
    // Update display
    updateUserButtonDisplay();
}

function showAccessRequestModal() {
    const modal = document.getElementById('accessRequestModal');
    const displayUserName = document.getElementById('displayUserName');
    
    const currentUserProfile = window.FirebaseAPI.currentUserProfile();
    if (displayUserName && currentUserProfile) {
        displayUserName.textContent = currentUserProfile.displayName || currentUserProfile.username;
    }
    
    modal.style.display = 'block';
}

async function sendAccessRequest() {
    showNotification('Sending access request...', 'info');

    const result = await window.FirebaseAPI.sendAccessRequest(currentSessionId);

    if (result.success) {
        showNotification('Access request sent! Waiting for creator approval...', 'success');
        showWaitingPage();
    } else if (result.alreadyPending) {
        showNotification('Access request already pending. Please wait for approval.', 'info');
        showWaitingPage();
    } else {
        showNotification('Failed to send request: ' + (result.error || 'Unknown error'), 'error');
    }
}

function showAccessRequestsModal() {
    const modal = document.getElementById('requestsModal');
    const requestsList = document.getElementById('requestsList');
    if (!modal || !requestsList) return;
    
    populateAccessRequestsList(requestsList);
    modal.style.display = 'block';
}

function populateAccessRequestsList(listEl) {
    const container = listEl || document.getElementById('requestsList');
    if (!container) return;

    const pendingRequests = (currentSession.accessRequests || []).filter(req => req.status === 'pending');
    
    if (pendingRequests.length === 0) {
        container.innerHTML = '<p class="no-requests">No pending access requests</p>';
        return;
    }

    container.innerHTML = pendingRequests.map(request => {
        let dateStr = '';
        try {
            const ts = request.requestedAt;
            dateStr = ts ? (ts.toDate ? new Date(ts.toDate()).toLocaleString() : new Date(ts).toLocaleString()) : '';
        } catch (e) { dateStr = ''; }
        return `
            <div class="request-item">
                <div class="request-info">
                    <div class="request-user">${escapeHtml(request.username || 'Unknown')}</div>
                    <div class="request-email">${escapeHtml(request.email || '')}</div>
                    ${dateStr ? `<div class="request-date">${dateStr}</div>` : ''}
                </div>
                <div class="request-actions">
                    <button class="approve-btn" onclick="handleAccessRequest('${request.userId}', 'approved')">Approve</button>
                    <button class="reject-btn" onclick="handleAccessRequest('${request.userId}', 'rejected')">Reject</button>
                </div>
            </div>
        `;
    }).join('');
}

async function handleAccessRequest(userId, action) {
    showNotification(`${action === 'approved' ? 'Approving' : 'Rejecting'} access request...`, 'info');

    const result = await window.FirebaseAPI.handleSessionAccessRequest(currentSessionId, userId, action);

    if (result.success) {
        showNotification(`Access request ${action} successfully`, 'success');
        // Refresh session data so the list updates
        const sessionResult = await window.FirebaseAPI.getSession(currentSessionId);
        if (sessionResult.success) {
            currentSession = sessionResult.session;
            updateAccessRequestsCount();
            displayAuthorizedUsers();
            // Refresh the requests list in the open modal
            populateAccessRequestsList();
        }
    } else {
        showNotification('Failed to process request: ' + (result.error || 'Unknown error'), 'error');
    }
}

function showAddMRModal() {
    const modal = document.getElementById('addMRModal');
    
    // Clear form
    document.getElementById('mrUrl').value = '';
    document.getElementById('mrDescription').value = '';
    
    modal.style.display = 'block';
}

async function handleAddMR(e) {
    e.preventDefault();
    
    const mrUrl = document.getElementById('mrUrl').value.trim();
    const userDescription = document.getElementById('mrDescription').value.trim();
    
    if (!mrUrl) {
        showNotification('Please enter a GitLab MR URL', 'error');
        return;
    }
    
    // Check for duplicate URL
    const isDuplicate = mergeRequests.some(mr => mr.url === mrUrl);
    if (isDuplicate) {
        showNotification('This MR link is already added to this session!', 'error');
        return;
    }
    
    // Validate URL format
    const urlValidation = window.GitLabAPI.parseMRUrl(mrUrl);
    if (!urlValidation.success) {
        showNotification('Invalid GitLab MR URL: ' + urlValidation.error, 'error');
        return;
    }
    
    showNotification('Adding merge request...', 'info');
    
    const result = await window.FirebaseAPI.addMergeRequest(currentSessionId, mrUrl, userDescription);
    
    if (result.success) {
        showNotification('Merge request added successfully!', 'success');
        document.getElementById('addMRModal').style.display = 'none';
        loadMergeRequests();
    } else {
        showNotification('Failed to add merge request: ' + result.error, 'error');
    }
}

async function loadMergeRequests() {
    const mrContainer = document.getElementById('mrContainer');
    const loadingIndicator = document.getElementById('loadingIndicator');
    
    if (loadingIndicator) loadingIndicator.style.display = 'block';
    
    const result = await window.FirebaseAPI.getSessionMergeRequests(currentSessionId);
    
    if (result.success) {
        mergeRequests = result.mergeRequests;
        displayMergeRequests(mergeRequests);
    } else {
        showNotification('Failed to load merge requests: ' + result.error, 'error');
        if (mrContainer) {
            mrContainer.innerHTML = '<p class="error">Failed to load merge requests</p>';
        }
    }
    
    if (loadingIndicator) loadingIndicator.style.display = 'none';
}

function displayMergeRequests(mrs) {
    const mrContainer = document.getElementById('mrContainer');
    if (!mrContainer) return;
    
    if (mrs.length === 0) {
        mrContainer.innerHTML = '<p class="no-mrs">No merge requests added yet. Click "➕ Add GitLab Merge Request" to get started!</p>';
        return;
    }
    
    const currentUser = window.FirebaseAPI.currentUser();
    
    mrContainer.innerHTML = mrs.map(mr => {
        const mrSummary = window.GitLabAPI.generateMRSummary(mr);
        const canDelete = mr.addedByUserId === currentUser.uid || currentSession.creatorId === currentUser.uid;
        
        // Build approved-by list from GitLab data
        const approvedByList = mrSummary.approvedBy && mrSummary.approvedBy.length > 0
            ? mrSummary.approvedBy.map(a => `<span class="approver-badge">${escapeHtml(a.user.username || a.user.name)}</span>`).join(' ')
            : '<em style="color:var(--text-muted)">None yet</em>';
        
        // Status: show pipeline first, then MR state
        let statusHtml;
        if (mr.state === 'merged') {
            statusHtml = '<span class="status-badge merged">✅ Merged</span>';
        } else if (mrSummary.pipeline) {
            statusHtml = `<span class="status-badge ${mrSummary.pipeline.class}">${mrSummary.pipeline.icon} ${escapeHtml(mrSummary.pipeline.text)}</span>`;
        } else {
            statusHtml = `<span class="status-badge ${mrSummary.state.class}">${mrSummary.state.icon} ${escapeHtml(mrSummary.state.text)}</span>`;
        }
        
        const addedByName = mr.addedByUsername || 'Unknown';
        const fetchError = mr.fetchError ? `<div class="mr-fetch-error">⚠️ ${escapeHtml(mr.fetchError)}</div>` : '';
        
        // Format last fetched timestamp
        let lastUpdatedHtml = '';
        if (mr.lastFetchedAt) {
            try {
                const lastFetched = mr.lastFetchedAt.toDate ? mr.lastFetchedAt.toDate() : new Date(mr.lastFetchedAt);
                const timeAgo = formatTimeAgo(lastFetched);
                lastUpdatedHtml = `<div class="mr-last-updated">Last updated: ${timeAgo}</div>`;
            } catch (e) {
                console.warn('Error formatting last updated time:', e);
            }
        }
        
        return `
            <div class="mr-card" data-mr-id="${mr.id}">
                <div class="mr-card-header">
                    <a href="${mr.url}" target="_blank" rel="noopener" class="mr-title-link">
                        ${escapeHtml(mrSummary.title)}
                    </a>
                    <div class="mr-actions">
                        <button class="refresh-mr-btn" onclick="refreshMR('${mr.id}')" title="Refresh this MR">Refresh</button>
                        ${canDelete ? `<button class="delete-mr-btn" onclick="deleteMR('${mr.id}')" title="Remove MR">Remove</button>` : ''}
                    </div>
                </div>
                <table class="mr-details-table">
                    <tr>
                        <td class="mr-label">Created by:</td>
                        <td>${escapeHtml(addedByName)}</td>
                    </tr>
                    <tr>
                        <td class="mr-label">MR Link:</td>
                        <td><a href="${mr.url}" target="_blank" rel="noopener" class="mr-url-link">${escapeHtml(mr.url)}</a></td>
                    </tr>
                    <tr>
                        <td class="mr-label">Approved by:</td>
                        <td>${approvedByList}</td>
                    </tr>
                    <tr>
                        <td class="mr-label">Status:</td>
                        <td>${statusHtml}</td>
                    </tr>
                </table>
                ${fetchError}
                ${lastUpdatedHtml}
            </div>
        `;
    }).join('');
}

async function refreshMR(mrId) {
    showNotification('Refreshing MR data...', 'info');
    
    try {
        const result = await window.FirebaseAPI.refreshMergeRequest(mrId);
        
        if (result.success) {
            showNotification('MR data refreshed successfully', 'success');
            loadMergeRequests(); // Reload all MRs to show updated data
        } else {
            showNotification('Failed to refresh MR: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Error during MR refresh:', error);
        if (error.message.includes('token') || error.message.includes('authenticate')) {
            showNotification('Authentication required. Please update your GitLab token.', 'error');
            // Optionally show token modal
            setTimeout(() => {
                if (typeof showGitLabTokenModal === 'function') {
                    showGitLabTokenModal();
                }
            }, 2000);
        } else {
            showNotification('Failed to refresh MR: ' + error.message, 'error');
        }
    }
}

async function refreshAllMRs() {
    const refreshBtn = document.getElementById('refreshAllBtn');
    
    if (!refreshBtn) return;
    
    // Disable button during refresh
    const originalText = refreshBtn.innerHTML;
    refreshBtn.disabled = true;
    refreshBtn.innerHTML = '🔄 Refreshing...';
    
    showNotification('Starting refresh for all merge requests...', 'info');
    
    try {
        // Use the new bulk refresh function
        const result = await window.FirebaseAPI.refreshAllSessionMergeRequests(
            currentSessionId,
            (progress) => {
                // Update progress in button text
                refreshBtn.innerHTML = `🔄 Refreshing ${progress.current}/${progress.total}`;
                
                // Show progress notification
                showNotification(
                    `Refreshing ${progress.current}/${progress.total}: ${progress.currentMR}`,
                    'info'
                );
            }
        );
        
        if (result.success) {
            // Show detailed results
            if (result.failed.length === 0) {
                showNotification(`✅ All ${result.refreshed.length} merge requests updated successfully!`, 'success');
            } else {
                showNotification(
                    `⚠️ Refresh completed: ${result.refreshed.length} updated, ${result.failed.length} failed. Check MR details for errors.`,
                    'warning'
                );
            }
            
            // Reload the MR display to show updated data
            await loadMergeRequests();
        } else {
            showNotification('Failed to refresh merge requests: ' + result.error, 'error');
        }
        
    } catch (error) {
        console.error('Error during bulk refresh:', error);
        if (error.message.includes('token') || error.message.includes('authenticate')) {
            showNotification('Authentication required. Please update your GitLab token and try again.', 'error');
            // Optionally show token modal
            setTimeout(() => {
                if (typeof showGitLabTokenModal === 'function') {
                    showGitLabTokenModal();
                }
            }, 2000);
        } else {
            showNotification('Error refreshing merge requests: ' + error.message, 'error');
        }
    } finally {
        // Re-enable button
        refreshBtn.disabled = false;
        refreshBtn.innerHTML = originalText;
    }
}

async function deleteMR(mrId) {
    if (!confirm('Are you sure you want to remove this merge request from the session?')) {
        return;
    }
    
    showNotification('Removing merge request...', 'info');
    
    const result = await window.FirebaseAPI.deleteMergeRequest(mrId, currentSessionId);
    
    if (result.success) {
        showNotification('Merge request removed successfully', 'success');
        loadMergeRequests(); // Reload list
    } else {
        showNotification('Failed to remove merge request: ' + result.error, 'error');
    }
}

function showMRDetails(mrId) {
    const mr = mergeRequests.find(m => m.id === mrId);
    if (!mr) return;
    
    const modal = document.getElementById('mrDetailsModal');
    const title = document.getElementById('mrDetailsTitle');
    const content = document.getElementById('mrDetailsContent');
    
    title.textContent = `MR Details: ${mr.title}`;
    
    const mrSummary = window.GitLabAPI.generateMRSummary(mr);
    
    content.innerHTML = `
        <div class="mr-details-content">
            <div class="mr-basic-info">
                <h4>Basic Information</h4>
                <div class="info-grid">
                    <div class="info-item">
                        <label>Title:</label>
                        <span>${escapeHtml(mrSummary.title)}</span>
                    </div>
                    <div class="info-item">
                        <label>Author:</label>
                        <span>${escapeHtml(mrSummary.author.name)} (@${escapeHtml(mrSummary.author.username)})</span>
                    </div>
                    <div class="info-item">
                        <label>State:</label>
                        <span class="state-badge ${mrSummary.state.class}">
                            ${mrSummary.state.icon} ${mrSummary.state.text}
                        </span>
                    </div>
                    <div class="info-item">
                        <label>Branches:</label>
                        <span>${escapeHtml(mrSummary.sourceBranch)} → ${escapeHtml(mrSummary.targetBranch)}</span>
                    </div>
                </div>
            </div>
            
            ${mrSummary.description ? `
                <div class="mr-description">
                    <h4>Description</h4>
                    <div class="description-content">${escapeHtml(mrSummary.description)}</div>
                </div>
            ` : ''}
            
            <div class="mr-status-info">
                <h4>Status Information</h4>
                <div class="info-grid">
                    ${mrSummary.pipeline ? `
                        <div class="info-item">
                            <label>Pipeline:</label>
                            <span class="pipeline-badge ${mrSummary.pipeline.class}">
                                ${mrSummary.pipeline.icon} ${mrSummary.pipeline.text}
                            </span>
                        </div>
                    ` : ''}
                    <div class="info-item">
                        <label>Approvals:</label>
                        <span>${mrSummary.approvals}</span>
                    </div>
                    <div class="info-item">
                        <label>Created:</label>
                        <span>${mrSummary.createdAt}</span>
                    </div>
                    <div class="info-item">
                        <label>Last Updated:</label>
                        <span>${mrSummary.updatedAt}</span>
                    </div>
                    ${mrSummary.mergedAt ? `
                        <div class="info-item">
                            <label>Merged:</label>
                            <span>${mrSummary.mergedAt}</span>
                        </div>
                    ` : ''}
                </div>
            </div>
            
            ${mrSummary.approvedBy.length > 0 ? `
                <div class="mr-approvers">
                    <h4>Approved By</h4>
                    <div class="approvers-grid">
                        ${mrSummary.approvedBy.map(approval => `
                            <div class="approver-item">
                                ${approval.user.avatar_url ? `<img src="${approval.user.avatar_url}" alt="${approval.user.name}" class="approver-avatar">` : '<div class="approver-avatar-placeholder">👤</div>'}
                                <div class="approver-info">
                                    <div class="approver-name">${escapeHtml(approval.user.name)}</div>
                                    <div class="approver-username">@${escapeHtml(approval.user.username)}</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
            
            ${mrSummary.assignees.length > 0 ? `
                <div class="mr-assignees">
                    <h4>Assignees</h4>
                    <div class="assignees-grid">
                        ${mrSummary.assignees.map(assignee => `
                            <div class="assignee-item">
                                ${assignee.avatar_url ? `<img src="${assignee.avatar_url}" alt="${assignee.name}" class="assignee-avatar">` : '<div class="assignee-avatar-placeholder">👤</div>'}
                                <div class="assignee-info">
                                    <div class="assignee-name">${escapeHtml(assignee.name)}</div>
                                    <div class="assignee-username">@${escapeHtml(assignee.username)}</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
            
            <div class="mr-actions-section">
                <h4>Actions</h4>
                <div class="action-buttons">
                    <button class="action-btn" onclick="window.open('${mrSummary.url}', '_blank')">
                        🔗 View in GitLab
                    </button>
                    <button class="action-btn" onclick="refreshMR('${mr.id}'); document.getElementById('mrDetailsModal').style.display = 'none';">
                        🔄 Refresh Data
                    </button>
                </div>
            </div>
        </div>
    `;
    
    modal.style.display = 'block';
}

function shareSession() {
    const shareUrl = window.location.href;
    
    if (navigator.share) {
        navigator.share({
            title: `GitLab MR Tracker - ${currentSession.title}`,
            text: `Join my GitLab merge request tracking session: ${currentSession.title}`,
            url: shareUrl
        }).catch(console.error);
    } else {
        // Fallback to clipboard
        navigator.clipboard.writeText(shareUrl).then(() => {
            showNotification('Session link copied to clipboard!', 'success');
        }).catch(() => {
            // Fallback to showing the URL
            prompt('Copy this link to share the session:', shareUrl);
        });
    }
}

function startAutoRefresh() {
    // Refresh MR data every 5 minutes
    refreshInterval = setInterval(() => {
        if (mergeRequests.length > 0) {
            console.log('Auto-refreshing MR data...');
            refreshAllMRs();
        }
    }, 5 * 60 * 1000); // 5 minutes
}

function stopAutoRefresh() {
    if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
    }
}

// Theme customizer and other shared functions
function setupThemeCustomizer() {
    const themeBtn = document.getElementById('themeCustomizerBtn');
    const themePopup = document.getElementById('themeCustomizerPopup');
    const themeClose = document.getElementById('themeCustomizerClose');
    const primaryPicker = document.getElementById('primaryColorPicker');
    const secondaryPicker = document.getElementById('secondaryColorPicker');
    const resetColorsBtn = document.getElementById('resetColorsBtn');
    
    // Load saved theme
    loadSavedTheme();
    
    if (themeBtn && themePopup) {
        themeBtn.addEventListener('click', () => {
            themePopup.style.display = themePopup.style.display === 'block' ? 'none' : 'block';
        });
    }
    
    if (themeClose) {
        themeClose.addEventListener('click', () => {
            themePopup.style.display = 'none';
        });
    }
    
    if (primaryPicker) {
        primaryPicker.addEventListener('input', (e) => {
            updateThemeColor('--primary-color', e.target.value);
            document.getElementById('primaryColorValue').textContent = e.target.value;
            updateColorPreview('primaryColorPreview', e.target.value);
            saveThemeColors();
        });
    }
    
    if (secondaryPicker) {
        secondaryPicker.addEventListener('input', (e) => {
            updateThemeColor('--secondary-color', e.target.value);
            document.getElementById('secondaryColorValue').textContent = e.target.value;
            updateColorPreview('secondaryColorPreview', e.target.value);
            saveThemeColors();
        });
    }
    
    if (resetColorsBtn) {
        resetColorsBtn.addEventListener('click', () => {
            const gitlabOrange = '#b66035';
            const gitlabPurple = '#a38929';
            
            primaryPicker.value = gitlabOrange;
            secondaryPicker.value = gitlabPurple;
            
            updateThemeColor('--primary-color', gitlabOrange);
            updateThemeColor('--secondary-color', gitlabPurple);
            
            document.getElementById('primaryColorValue').textContent = gitlabOrange;
            document.getElementById('secondaryColorValue').textContent = gitlabPurple;
            
            updateColorPreview('primaryColorPreview', gitlabOrange);
            updateColorPreview('secondaryColorPreview', gitlabPurple);
            
            saveThemeColors();
            showNotification('Theme reset to GitLab colors', 'success');
        });
    }
    
    document.addEventListener('click', (e) => {
        if (themePopup && !themePopup.contains(e.target) && !themeBtn.contains(e.target)) {
            themePopup.style.display = 'none';
        }
    });
}

function updateThemeColor(property, color) {
    document.documentElement.style.setProperty(property, color);
}

function updateColorPreview(previewId, color) {
    const preview = document.getElementById(previewId);
    if (preview) {
        preview.style.backgroundColor = color;
    }
}

function saveThemeColors() {
    const primary = document.getElementById('primaryColorPicker').value;
    const secondary = document.getElementById('secondaryColorPicker').value;
    
    localStorage.setItem('gitlabMRTracker_themeColors', JSON.stringify({
        primary: primary,
        secondary: secondary
    }));
}

function loadSavedTheme() {
    const saved = localStorage.getItem('gitlabMRTracker_themeColors');
    
    if (saved) {
        try {
            const colors = JSON.parse(saved);
            updateThemeColor('--primary-color', colors.primary);
            updateThemeColor('--secondary-color', colors.secondary);
            
            if (document.getElementById('primaryColorPicker')) {
                document.getElementById('primaryColorPicker').value = colors.primary;
                document.getElementById('primaryColorValue').textContent = colors.primary;
                updateColorPreview('primaryColorPreview', colors.primary);
            }
            
            if (document.getElementById('secondaryColorPicker')) {
                document.getElementById('secondaryColorPicker').value = colors.secondary;
                document.getElementById('secondaryColorValue').textContent = colors.secondary;
                updateColorPreview('secondaryColorPreview', colors.secondary);
            }
        } catch (e) {
            console.error('Failed to load saved theme:', e);
        }
    }
}

function showUserInterface() {
    const userButton = document.getElementById('userButton');
    if (userButton) {
        userButton.style.display = 'block';
        updateUserButtonDisplay();
    }
}

function updateUserButtonDisplay() {
    const currentUserProfile = window.FirebaseAPI.currentUserProfile();
    if (!currentUserProfile) return;
    
    const userDisplayName = document.getElementById('userDisplayName');
    const dropdownUserName = document.getElementById('dropdownUserName');
    const dropdownUserEmail = document.getElementById('dropdownUserEmail');
    
    if (userDisplayName) userDisplayName.textContent = currentUserProfile.displayName || currentUserProfile.username;
    if (dropdownUserName) dropdownUserName.textContent = currentUserProfile.displayName || currentUserProfile.username;
    if (dropdownUserEmail) dropdownUserEmail.textContent = currentUserProfile.email;
}

function showGitLabTokenModal() {
    const modal = document.getElementById('gitlabTokenModal');
    const tokenDisplay = document.getElementById('tokenDisplay');
    const newGitlabToken = document.getElementById('newGitlabToken');
    const gitlabInstanceUrl = document.getElementById('gitlabInstanceUrl');
    const toggleTokenVisibility = document.getElementById('toggleTokenVisibility');
    const updateTokenForm = document.getElementById('updateTokenForm');
    
    if (!modal) return;
    
    console.log('🔑 Opening GitLab Token Modal');
    
    // Check token availability WITHOUT retrieving the actual token (secure)
    window.FirebaseAPI.checkTokenAvailability().then(tokenStatus => {
        console.log('Token status:', tokenStatus);
        
        if (tokenStatus.available) {
            // Show that token exists without revealing it
            if (tokenDisplay) {
                tokenDisplay.value = '✅ Token Available (Encrypted & Secure)';
                tokenDisplay.disabled = true;
                tokenDisplay.style.color = '#28a745';
            }
        } else {
            if (tokenDisplay) {
                tokenDisplay.value = '❌ No Token - Please Add New Token';
                tokenDisplay.disabled = true;
                tokenDisplay.style.color = '#dc3545';
            }
        }
    }).catch(error => {
        console.log('Token check error:', error);
        if (tokenDisplay) {
            tokenDisplay.value = '⚠️ Token Check Failed - Please Update';
            tokenDisplay.disabled = true;
            tokenDisplay.style.color = '#ffc107';
        }
    });
    
    // Set current GitLab instance URL (non-sensitive data)
    const currentUserProfile = window.FirebaseAPI.currentUserProfile();
    if (gitlabInstanceUrl) {
        gitlabInstanceUrl.value = currentUserProfile?.gitlabInstanceUrl || 'https://gitlab.com';
    }
    
    // REMOVE toggle visibility - tokens should NEVER be displayed in plain text for security
    if (toggleTokenVisibility) {
        toggleTokenVisibility.style.display = 'none';
    }
    
    // Update token form
    if (updateTokenForm) {
        updateTokenForm.onsubmit = async (e) => {
            e.preventDefault();
            
            const newToken = newGitlabToken.value.trim();
            const instanceUrl = gitlabInstanceUrl.value.trim();
            
            if (!newToken) {
                showNotification('Please enter a new access token', 'error');
                return;
            }
            
            if (!window.GitLabAPI.validateInstanceUrl(instanceUrl)) {
                showNotification('Please enter a valid GitLab instance URL', 'error');
                return;
            }
            
            showNotification('Testing new token...', 'info');
            
            // Test the token first
            const testResult = await window.GitLabAPI.testConnection(newToken, instanceUrl);
            
            if (!testResult.success) {
                showNotification('Token test failed: ' + testResult.error, 'error');
                return;
            }
            
            // Update user profile
            const currentUser = window.FirebaseAPI.currentUser();
            if (!currentUser) {
                showNotification('User not authenticated', 'error');
                return;
            }
            
            // Store token securely in session (not in database)
            window.FirebaseAPI.storeGitLabToken(newToken, true, instanceUrl); // remember me = true
            
            // Update only the GitLab instance URL in user profile (no token)
            const updateResult = await window.FirebaseAPI.updateUserProfile(currentUser.uid, {
                gitlabInstanceUrl: instanceUrl,
                tokenExpiry: new Date(Date.now() + 36000000) // 10 hours from now
            });
            
            if (updateResult.success) {
                showNotification('GitLab token updated successfully!', 'success');
                modal.style.display = 'none';
                newGitlabToken.value = '';
            } else {
                showNotification('Failed to update token: ' + updateResult.error, 'error');
            }
        };
    }
    
    // Test token button - Test current token WITHOUT exposing it
    const testTokenBtn = document.getElementById('testTokenBtn');
    if (testTokenBtn) {
        testTokenBtn.onclick = async () => {
            showNotification('Testing current token connection...', 'info');
            
            try {
                // Use safe test method that doesn't clear tokens on failure
                const result = await window.FirebaseAPI.gitlabAPI.testCurrentUser();
                
                if (result.success && result.user) {
                    showNotification(`✅ Token Valid! Connected as: ${result.user.name} (@${result.user.username})`, 'success');
                } else {
                    if (result.needsRefresh) {
                        showNotification('❌ Token expired - Please update your GitLab token', 'error');
                    } else {
                        showNotification(`❌ Token test failed: ${result.error}`, 'error');
                    }
                }
            } catch (error) {
                console.error('Token test error:', error);
                showNotification(`❌ Token test failed: ${error.message}`, 'error');
            }
        };
    }
    
    // Close modal handlers
    const closeTokenModal = document.getElementById('closeTokenModal');
    if (closeTokenModal) {
        closeTokenModal.onclick = () => {
            modal.style.display = 'none';
        };
    }
    
    window.onclick = (event) => {
        if (event.target === modal) {
            modal.style.display = 'none';
        }
    };
    
    modal.style.display = 'block';
}

// Utility functions
function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

function formatTimeAgo(date) {
    const now = new Date();
    const diffMs = now - date;
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSeconds < 60) {
        return 'just now';
    } else if (diffMinutes < 60) {
        return `${diffMinutes} minute${diffMinutes === 1 ? '' : 's'} ago`;
    } else if (diffHours < 24) {
        return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
    } else if (diffDays < 7) {
        return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
    } else {
        return date.toLocaleDateString();
    }
}

function showNotification(message, type = 'info', duration = 3000) {
    const container = document.getElementById('messageContainer');
    if (!container) return;
    
    container.innerHTML = '';
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    
    container.appendChild(notification);
    
    if (duration > 0) {
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, duration);
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    stopAutoRefresh();
});

// Export functions for global use
window.refreshMR = refreshMR;
window.deleteMR = deleteMR;
window.showMRDetails = showMRDetails;
window.handleAccessRequest = handleAccessRequest;

console.log('Session script loaded successfully');