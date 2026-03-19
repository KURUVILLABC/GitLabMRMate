// Main script for GitLab MR Tracker index page
// FirebaseAPI is guaranteed to be loaded before this script runs
console.log('Main script loaded, FirebaseAPI available:', !!window.FirebaseAPI);
initializeApp();

function initializeApp() {
    console.log('FirebaseAPI loaded, initializing app...');
    
    // Check for existing session first
    if (window.FirebaseAPI.checkExistingSession()) {
        showUserInterface();
        
        // No automatic token checking - user manages tokens manually via the top-right menu
        
        setTimeout(loadUserSessions, 1000);
    } else {
        showAuthInterface();
    }
    
    // Setup authentication handlers
    setupAuthHandlers();
    
    // Setup user interface handlers
    setupUserInterfaceHandlers();
    
    // Setup session form
    setupSessionForm();
    
    // Setup theme customizer
    setupThemeCustomizer();
    
    // Setup user button handlers
    setupUserButton();
}

// Remove the entire checkGitLabTokenStatus function - no automatic token checking
// Users will manage tokens manually via the top-right menu button

// Validate token silently without showing notifications

// Validate token silently without showing notifications
async function validateTokenSilently() {
    const token = window.FirebaseAPI.getGitLabToken();
    const currentUser = window.FirebaseAPI.currentUser();
    
    if (!token || !currentUser) {
        return;
    }
    
    const instanceUrl = currentUser.gitlabInstanceUrl || 'https://gitlab.com';
    
    try {
        const result = await window.GitLabAPI.testConnection(token, instanceUrl);
        
        if (result.success) {
            console.log('✅ Token validation successful - user fully authenticated');
            showNotification(`Welcome back ${result.user.name}! Ready to track merge requests.`, 'success');
        } else {
            console.log('❌ Token validation failed:', result.error);
            showNotification('GitLab token validation failed. Please update your access token.', 'error');
            setTimeout(() => {
                showGitLabTokenModal();
            }, 2000);
        }
    } catch (error) {
        console.error('Token validation error:', error);
        showNotification('Error validating GitLab token. Please check your connection.', 'error');
    }
}

// Validate token and automatically show interface if valid
async function validateTokenAndShowInterface() {
    const token = window.FirebaseAPI.getGitLabToken();
    const currentUser = window.FirebaseAPI.currentUser();
    
    if (!token || !currentUser) {
        showNotification('Authentication required', 'warning');
        return;
    }
    
    const instanceUrl = currentUser.gitlabInstanceUrl || 'https://gitlab.com';
    
    try {
        const result = await window.GitLabAPI.testConnection(token, instanceUrl);
        
        if (result.success) {
            showNotification(`Welcome back ${result.user.name}! GitLab connection active.`, 'success');
            showUserInterface();
            // Load user sessions after successful validation
            setTimeout(loadUserSessions, 1000);
        } else {
            showNotification('GitLab token validation failed. Please update your access token.', 'error');
            setTimeout(() => {
                showGitLabTokenModal();
            }, 2000);
        }
    } catch (error) {
        console.error('Token validation error:', error);
        showNotification('Error validating GitLab token. Please check your connection.', 'error');
    }
}

function setupAuthHandlers() {
    console.log('Setting up authentication handlers');
    
    // Check if GitLab API is loaded - limit retries to prevent infinite loop
    if (!window.GitLabAPI) {
        console.warn('GitLab API not loaded yet. Will setup handlers without API validation.');
        // Continue setup without GitLab API - it will be available when needed
    }
    
    // GitLab OAuth sign-in button
    const gitlabSignInBtn = document.getElementById('gitlabSignInBtn');
    if (gitlabSignInBtn) {
        gitlabSignInBtn.addEventListener('click', handleGitLabOAuth);
    }
    
    // Toggle manual authentication
    const toggleManualAuth = document.getElementById('toggleManualAuth');
    const manualAuthSection = document.getElementById('manualAuthSection');
    const quickLoginSection = document.getElementById('quickLoginSection');
    
    if (toggleManualAuth && manualAuthSection) {
        toggleManualAuth.addEventListener('click', (e) => {
            e.preventDefault();
            const isHidden = manualAuthSection.style.display === 'none';
            manualAuthSection.style.display = isHidden ? 'block' : 'none';
            if (quickLoginSection) quickLoginSection.style.display = 'none';
            toggleManualAuth.textContent = isHidden ? 'Use GitLab OAuth instead' : 'Use manual setup instead';
        });
    }
    
    // Toggle quick login
    const toggleQuickLogin = document.getElementById('toggleQuickLogin');
    if (toggleQuickLogin && quickLoginSection) {
        toggleQuickLogin.addEventListener('click', (e) => {
            e.preventDefault();
            const isHidden = quickLoginSection.style.display === 'none';
            quickLoginSection.style.display = isHidden ? 'block' : 'none';
            if (manualAuthSection) manualAuthSection.style.display = 'none';
        });
    }
    
    // Manual GitLab form submission
    const manualGitLabForm = document.getElementById('manualGitLabForm');
    if (manualGitLabForm) {
        manualGitLabForm.addEventListener('submit', handleManualGitLabAuth);
    }
    
    // Quick login form submission
    const quickLoginForm = document.getElementById('quickLoginForm');
    if (quickLoginForm) {
        quickLoginForm.addEventListener('submit', handleQuickLogin);
    }
}

async function handleGitLabOAuth() {
    showNotification('GitLab OAuth integration requires backend setup. Please use manual setup for now.', 'info');
    
    // Simulate OAuth flow for demonstration
    // In a real implementation, this would redirect to GitLab OAuth
    console.log('GitLab OAuth would be initiated here');
}

async function handleManualGitLabAuth(e) {
    e.preventDefault();
    
    console.log('Starting manual GitLab authentication...');
    
    // Check if GitLab API is available when needed
    if (!window.GitLabAPI) {
        showNotification('GitLab API is still loading. Please wait a moment and try again.', 'warning');
        return;
    }
    
    const email = document.getElementById('gitlabEmail').value.trim();
    const userPassword = document.getElementById('userPassword').value.trim();
    const username = document.getElementById('gitlabUsername').value.trim() || 'auto';
    const token = document.getElementById('gitlabToken').value.trim();
    const instanceUrl = document.getElementById('gitlabUrl').value.trim();
    
    // Basic field validation
    if (!email || !userPassword || !token || !instanceUrl) {
        showNotification('Please fill in all required fields', 'error');
        return;
    }
    
    // Improved email validation
    if (!email.includes('@')) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }
    
    // Validate instance URL
    if (!window.GitLabAPI.validateInstanceUrl(instanceUrl)) {
        showNotification('Please enter a valid GitLab instance URL (must start with http:// or https://)', 'error');
        return;
    }
    
    try {
        showNotification('🔄 Connecting to GitLab...', 'info');
        
        // First test the token to ensure it works
        console.log('Testing GitLab token:', { instanceUrl, tokenLength: token.length });
        const testResult = await window.GitLabAPI.testConnection(token, instanceUrl);
        
        if (!testResult.success) {
            console.error('GitLab connection test failed:', testResult.error);
            showNotification(`GitLab connection failed: ${testResult.error}`, 'error');
            return;
        }
        
        console.log('GitLab connection successful, user:', testResult.user.username);
        showNotification('✅ GitLab connection verified! Creating account...', 'info');
        
        // Proceed with sign-in including password (FirebaseAPI already validated at startup)
        const result = await window.FirebaseAPI.signInManuallyWithPassword(username, email, userPassword, token, instanceUrl);
        
        if (result.success) {
            showNotification(`🎉 Welcome ${testResult.user.name}! Password-based login enabled.`, 'success');
            showUserInterface();
            setTimeout(loadUserSessions, 1000);
            
            // Clear the form for security
            document.getElementById('manualGitLabForm').reset();
        } else {
            console.error('Manual sign-in failed:', result.error);
            showNotification(`Sign-in failed: ${result.error}`, 'error');
        }
    } catch (error) {
        console.error('Unexpected error during manual auth:', error);
        showNotification(`Unexpected error: ${error.message}`, 'error');
    }
}

function setupUserInterfaceHandlers() {
    // Sign out functionality
    // Will be set up when user interface is shown
}

function setupUserButton() {
    const userProfileBtn = document.getElementById('userProfileBtn');
    const userDropdown = document.getElementById('userDropdown');
    const gitlabTokenBtn = document.getElementById('gitlabTokenBtn');
    const signOutBtn = document.getElementById('signOutBtn');
    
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
            // Clear GitLab tokens for security
            window.FirebaseAPI.clearGitLabTokens();
            
            const result = await window.FirebaseAPI.signOutUser();
            if (result.success) {
                showNotification('Successfully signed out. All tokens cleared for security.', 'success');
                showAuthInterface();
            } else {
                showNotification('Error signing out: ' + result.error, 'error');
            }
            userDropdown.classList.remove('show');
        });
    }
}

function setupSessionForm() {
    const createSessionForm = document.getElementById('createSessionForm');
    
    if (createSessionForm) {
        createSessionForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const currentUser = window.FirebaseAPI.currentUser();
            const currentUserProfile = window.FirebaseAPI.currentUserProfile();
            
            if (!currentUser || !currentUserProfile) {
                showNotification('Please sign in to create a session', 'error');
                return;
            }
            
            const sessionTitle = document.getElementById('sessionTitle').value.trim();
            const sessionDescription = document.getElementById('sessionDescription').value.trim();
            const sessionPassword = document.getElementById('sessionPassword').value.trim();
            
            if (!sessionTitle || !sessionPassword) {
                showNotification('Please enter session title and password', 'error');
                return;
            }
            
            if (sessionPassword.length < 4) {
                showNotification('Session password must be at least 4 characters', 'error');
                return;
            }
            
            showNotification('Creating session...', 'info');
            
            // Create session data
            const sessionData = {
                title: sessionTitle,
                description: sessionDescription,
                creator: currentUserProfile.displayName || currentUserProfile.username,
                password: sessionPassword // In production, this should be hashed
            };
            
            const result = await window.FirebaseAPI.createSession(sessionData);
            
            if (result.success) {
                showNotification('Session created successfully!', 'success');
                
                // Clear form
                document.getElementById('sessionTitle').value = '';
                document.getElementById('sessionDescription').value = '';
                document.getElementById('sessionPassword').value = '';
                
                // Refresh sessions list
                loadUserSessions();
            } else {
                showNotification('Error creating session: ' + result.error, 'error');
            }
        });
    }
}

async function loadUserSessions() {
    const currentUser = window.FirebaseAPI.currentUser();
    if (!currentUser) {
        return;
    }
    
    const sessionsList = document.getElementById('sessionsList');
    if (!sessionsList) {
        return;
    }
    
    showNotification('Loading your sessions...', 'info');
    
    const result = await window.FirebaseAPI.getUserSessions(currentUser.uid);
    
    if (result.success) {
        displayUserSessions(result.sessions);
        showNotification(`Loaded ${result.sessions.length} session(s)`, 'success');
    } else {
        showNotification('Error loading sessions: ' + result.error, 'error');
        sessionsList.innerHTML = '<p class="error">Failed to load sessions</p>';
    }
}

function displayUserSessions(sessions) {
    const sessionsList = document.getElementById('sessionsList');
    if (!sessionsList) return;
    
    if (sessions.length === 0) {
        sessionsList.innerHTML = '<p class="no-sessions">No sessions found. Create your first session above!</p>';
        return;
    }
    
    const currentUser = window.FirebaseAPI.currentUser();

    sessionsList.innerHTML = sessions.map(session => {
        const createdDate = session.createdAt ? new Date(session.createdAt.toDate()).toLocaleDateString() : 'Unknown';
        const mrCount = session.mergeRequests ? session.mergeRequests.length : 0;
        const isCreator = session.creatorId === currentUser.uid;
        
        return `
            <div class="session-card">
                <div class="session-header">
                    <h3>${escapeHtml(session.title)}</h3>
                    <div class="session-stats">
                        <span class="mr-count">📋 ${mrCount} MR(s)</span>
                    </div>
                </div>
                
                <div class="session-info">
                    ${session.description ? `<p class="session-description">${escapeHtml(session.description)}</p>` : ''}
                    <div class="session-meta">
                        <span class="created-date">📅 Created: ${createdDate}</span>
                        <span class="authorized-users">👥 ${session.authorizedUsers ? session.authorizedUsers.length : 1} users</span>
                    </div>
                </div>
                
                <div class="session-actions">
                    <button class="open-session-btn" onclick="openSession('${session.id}')">Open Session</button>
                    <button class="share-session-btn" onclick="shareSession('${session.id}', '${escapeHtml(session.title)}')">Share</button>
                    ${isCreator ? `<button class="delete-session-btn" onclick="deleteSession('${session.id}', '${escapeHtml(session.title)}')">🗑️ Remove</button>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function openSession(sessionId) {
    window.location.href = `session.html?id=${sessionId}`;
}

async function deleteSession(sessionId, sessionTitle) {
    if (!confirm(`Are you sure you want to permanently delete the session "${sessionTitle}"?\n\nThis will also remove all merge requests in the session. This cannot be undone.`)) {
        return;
    }

    showNotification('Deleting session...', 'info');

    const result = await window.FirebaseAPI.deleteSession(sessionId);

    if (result.success) {
        showNotification('Session deleted successfully', 'success');
        loadUserSessions();
    } else {
        showNotification('Failed to delete session: ' + result.error, 'error');
    }
}

function shareSession(sessionId, sessionTitle) {
    const shareUrl = `${window.location.origin}/session.html?id=${sessionId}`;
    
    if (navigator.share) {
        navigator.share({
            title: `GitLab MR Tracker - ${sessionTitle}`,
            text: `Join my merge request tracking session: ${sessionTitle}`,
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
                
                // Update the token status display (without exposing the token)
                if (tokenDisplay) {
                    tokenDisplay.value = '✅ Token Available (Encrypted & Secure)';
                    tokenDisplay.style.color = '#28a745';
                }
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

function setupThemeCustomizer() {
    const themeBtn = document.getElementById('themeCustomizerBtn');
    const themePopup = document.getElementById('themeCustomizerPopup');
    const themeClose = document.getElementById('themeCustomizerClose');
    const primaryPicker = document.getElementById('primaryColorPicker');
    const secondaryPicker = document.getElementById('secondaryColorPicker');
    const resetColorsBtn = document.getElementById('resetColorsBtn');
    
    // Load saved theme
    loadSavedTheme();
    
    // Theme customizer toggle
    if (themeBtn && themePopup) {
        themeBtn.addEventListener('click', () => {
            themePopup.style.display = themePopup.style.display === 'block' ? 'none' : 'block';
        });
    }
    
    // Close theme customizer
    if (themeClose) {
        themeClose.addEventListener('click', () => {
            themePopup.style.display = 'none';
        });
    }
    
    // Color picker changes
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
    
    // Reset colors to GitLab theme
    if (resetColorsBtn) {
        resetColorsBtn.addEventListener('click', () => {
            const gitlabOrange = '#FC6D26';
            const gitlabPurple = '#FCA326';
            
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
    
    // Close popup when clicking outside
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
            
            // Update UI elements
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
    const authContainer = document.getElementById('gitlabAuthContainer');
    const mainContainer = document.getElementById('mainContainer');
    const userButton = document.getElementById('userButton');
    
    if (authContainer) authContainer.style.display = 'none';
    if (mainContainer) mainContainer.style.display = 'block';
    if (userButton) {
        userButton.style.display = 'block';
        updateUserButtonDisplay();
    }
}

function showAuthInterface() {
    const authContainer = document.getElementById('gitlabAuthContainer');
    const mainContainer = document.getElementById('mainContainer');
    const userButton = document.getElementById('userButton');
    
    if (authContainer) authContainer.style.display = 'block';
    if (mainContainer) mainContainer.style.display = 'none';
    if (userButton) userButton.style.display = 'none';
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

function showNotification(message, type = 'info', duration = 3000) {
    const container = document.getElementById('messageContainer');
    if (!container) return;
    
    // Remove existing notifications
    container.innerHTML = '';
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    
    container.appendChild(notification);
    
    // Auto remove after duration
    if (duration > 0) {
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, duration);
    }
}

// Quick login with email and password only
async function handleQuickLogin(e) {
    e.preventDefault();
    
    console.log('Starting quick login...');
    
    const email = document.getElementById('quickEmail').value.trim();
    const password = document.getElementById('quickPassword').value.trim();
    
    if (!email || !password) {
        showNotification('Please enter both email and password', 'error');
        return;
    }
    
    if (!email.includes('@')) {
        showNotification('Please enter a valid email address', 'error');
        return;
    }
    
    try {
        showNotification('🔄 Logging in...', 'info');
        
        const result = await window.FirebaseAPI.quickLoginWithPassword(email, password);
        
        if (result.success) {
            showNotification(`🎉 Welcome back! Logged in successfully.`, 'success');
            showUserInterface();
            setTimeout(loadUserSessions, 1000);
            
            // Clear the form for security
            document.getElementById('quickLoginForm').reset();
        } else {
            showNotification(`Login failed: ${result.error}`, 'error');
        }
    } catch (error) {
        console.error('Quick login error:', error);
        showNotification(`Login error: ${error.message}`, 'error');
    }
}

// Export functions for global use
window.openSession = openSession;
window.shareSession = shareSession;
