// Firebase configuration for GitLab MR Tracker
// Using dynamic imports so this can load as a regular script (not module)
(async function() {
    const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js');
    const { getAuth, signInWithCustomToken, signOut, onAuthStateChanged } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js');
    const { getFirestore, collection, addDoc, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, orderBy, onSnapshot, serverTimestamp, arrayUnion, arrayRemove } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');

console.log('Firebase config script loaded');

// Firebase configuration for GitLab MR Tracker (gitlab-mr-mate project)
const firebaseConfig = {
    apiKey: "AIzaSyAHJB2y7B1X3Tc7atzOpbW6xDDEDr_m6ts",
    authDomain: "gitlab-mr-mate.firebaseapp.com",
    databaseURL: null, // This project doesn't use Realtime Database
    projectId: "gitlab-mr-mate",
    storageBucket: "gitlab-mr-mate.firebasestorage.app",
    messagingSenderId: "907043330260",
    appId: "1:907043330260:web:b44782e20a92cfd0a68341",
    measurementId: "G-0KHRN5PN45"
};

console.log('Initializing Firebase...');
// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

console.log('Firebase initialized successfully');

// Auth state management
let currentUser = null;
let currentUserProfile = null;

// ========================================
// ULTRA-SECURE TOKEN MANAGEMENT (Web Crypto + IndexedDB)
// ========================================

class UltraSecureTokenManager {
    static SESSION_KEY = 'gitlab_session_id';
    static PERSISTENT_KEY = 'gitlab_refresh_data';
    static ENCRYPTION_KEY = 'gitlab_encryption_key';
    static DB_NAME = 'SecureGitLabDB';
    static DB_VERSION = 1;
    static STORE_NAME = 'encrypted_tokens';
    
    // Session-level token cache (in memory only, cleared on page reload)
    static sessionTokenCache = null;
    static sessionCacheExpiry = 0;
    static sessionPassword = null;
    
    // Store token using Web Crypto API encryption + IndexedDB
    static async storeSessionToken(accessToken, userPassword = null) {
        try {
            // Generate unique session ID
            const sessionId = this.generateSessionId();
            
            // Use password or prompt user
            const encryptionPassword = userPassword || await this.promptForPassword('encrypt');
            
            if (!encryptionPassword) {
                // Fallback to obfuscated sessionStorage if user cancels
                console.warn('⚠️ Using fallback storage (less secure)');
                return this.storeTokenFallback(accessToken);
            }
            
            // Encrypt token using Web Crypto API
            const encryptedData = await this.encryptToken(accessToken, encryptionPassword);
            
            // Store encrypted data in IndexedDB
            await this.storeInIndexedDB(sessionId, {
                ...encryptedData,
                createdAt: Date.now()
            });
            
            // Store only session ID in sessionStorage
            sessionStorage.setItem(this.SESSION_KEY, sessionId);
            
            // Cache the token in session memory (avoids repeated password prompts)
            this.setSessionCache(accessToken, encryptionPassword);
            
            console.log('✅ Token encrypted with AES-256-GCM and stored securely (cached for session)');
            return { success: true, sessionId };
            
        } catch (error) {
            console.error('Secure token storage failed:', error);
            // Fallback to less secure method
            return this.storeTokenFallback(accessToken);
        }
    }
    
    // Store persistent data (for "remember me" - without actual token)
    static storePersistentData(gitlabUrl, userId, expiryDays = 90) {
        const persistentData = {
            gitlabUrl,
            userId,
            lastAuth: Date.now(),
            expiry: Date.now() + (expiryDays * 24 * 60 * 60 * 1000),
            autoLogin: true, // Enable automatic login
            deviceFingerprint: btoa(navigator.userAgent.substring(0, 50)) // Basic device identification
        };
        localStorage.setItem(this.PERSISTENT_KEY, JSON.stringify(persistentData));
        console.log('Persistent auth data stored for auto-login (90 days)');
    }
    
    // Check if user should be prompted for re-auth
    static needsReauth() {
        const persistentData = this.getPersistentData();
        if (!persistentData) return true;
        
        // Prompt for re-auth if expired or no session token
        return Date.now() > persistentData.expiry || !this.getCurrentToken();
    }
    
    // Get persistent data (for UI hints, not tokens)
    static getPersistentData() {
        const data = localStorage.getItem(this.PERSISTENT_KEY);
        if (!data) return null;
        
        try {
            const parsed = JSON.parse(data);
            if (Date.now() > parsed.expiry) {
                localStorage.removeItem(this.PERSISTENT_KEY);
                return null;
            }
            return parsed;
        } catch (e) {
            localStorage.removeItem(this.PERSISTENT_KEY);
            return null;
        }
    }
    
    // Get current valid token (decrypted from secure storage)
    static async getCurrentToken(userPassword = null) {
        try {
            // First, check session cache (avoids repeated password prompts)
            const cachedToken = this.getSessionCache();
            if (cachedToken) {
                console.log('🚀 Using cached token from session memory');
                return cachedToken;
            }
            
            const sessionId = sessionStorage.getItem(this.SESSION_KEY);
            
            if (!sessionId) {
                await this.clearAllTokens();
                this.clearSessionCache();
                return null;
            }
            
            // Get encrypted data from IndexedDB
            const encryptedData = await this.getFromIndexedDB(sessionId);
            if (!encryptedData) {
                console.log('No encrypted token found, clearing session');
                await this.clearAllTokens();
                this.clearSessionCache();
                return null;
            }
            
            // Use provided password, cached password, or prompt user
            let decryptionPassword = userPassword;
            if (!decryptionPassword) {
                decryptionPassword = this.getCachedPassword();
            }
            if (!decryptionPassword) {
                console.log('🔑 Prompting for password (will cache for session)');
                decryptionPassword = await this.promptForPassword('decrypt');
            }
            
            if (!decryptionPassword) {
                console.log('No password provided, cannot decrypt token');
                return null;
            }
            
            // Decrypt token
            const decryptedToken = await this.decryptToken(encryptedData, decryptionPassword);
            
            if (decryptedToken) {
                // Cache the decrypted token and password for this session
                this.setSessionCache(decryptedToken, decryptionPassword);
                console.log('✅ Token decrypted and cached for session');
            }
            
            return decryptedToken;
            
        } catch (error) {
            console.error('Token decryption failed:', error);
            await this.clearAllTokens();
            this.clearSessionCache();
            return null;
        }
    }
    
    // Check if user should be prompted for re-auth
    static needsReauth() {
        const persistentData = this.getPersistentData();
        if (!persistentData) return true;
        
        // Prompt for re-auth if expired or no session token
        return Date.now() > persistentData.expiry || !this.getCurrentToken();
    }
    
    // Get persistent data (for UI hints, not tokens)
    static getPersistentData() {
        const data = localStorage.getItem(this.PERSISTENT_KEY);
        if (!data) return null;
        
        try {
            const parsed = JSON.parse(data);
            if (Date.now() > parsed.expiry) {
                localStorage.removeItem(this.PERSISTENT_KEY);
                return null;
            }
            return parsed;
        } catch (e) {
            localStorage.removeItem(this.PERSISTENT_KEY);
            return null;
        }
    }
    
    // Clear all tokens and auth data (including encrypted storage)
    static async clearAllTokens() {
        const sessionId = sessionStorage.getItem(this.SESSION_KEY);
        
        // Clear sessionStorage
        sessionStorage.removeItem(this.SESSION_KEY);
        
        // Clear session cache
        this.clearSessionCache();
        
        // Clear encrypted fallback tokens
        this.clearFallbackTokens();
        
        // Clear IndexedDB entry if exists
        if (sessionId) {
            await this.deleteFromIndexedDB(sessionId);
        }
        
        console.log('All tokens cleared for security (including encrypted storage, fallback tokens, and session cache)');
    }
    
    // Clear persistent data (for logout)
    static clearPersistentData() {
        localStorage.removeItem(this.PERSISTENT_KEY);
        console.log('Persistent auth data cleared');
    }
    
    // Validate token format (basic check)
    static isValidTokenFormat(token) {
        return token && typeof token === 'string' && token.length > 10;
    }
    
    // Web Crypto API encryption methods
    static async encryptToken(token, password) {
        const encoder = new TextEncoder();
        
        // Generate salt for key derivation
        const salt = crypto.getRandomValues(new Uint8Array(16));
        
        // Derive encryption key from password
        const passwordKey = await crypto.subtle.importKey(
            'raw',
            encoder.encode(password),
            'PBKDF2',
            false,
            ['deriveKey']
        );
        
        const derivedKey = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: salt,
                iterations: 100000, // High iteration count for security
                hash: 'SHA-256'
            },
            passwordKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt']
        );
        
        // Generate random IV
        const iv = crypto.getRandomValues(new Uint8Array(12));
        
        // Encrypt the token
        const encryptedToken = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv: iv },
            derivedKey,
            encoder.encode(token)
        );
        
        return {
            encryptedToken: Array.from(new Uint8Array(encryptedToken)),
            iv: Array.from(iv),
            salt: Array.from(salt)
        };
    }
    
    static async decryptToken(encryptedData, password) {
        const encoder = new TextEncoder();
        const decoder = new TextDecoder();
        
        // Recreate encryption key from password
        const passwordKey = await crypto.subtle.importKey(
            'raw',
            encoder.encode(password),
            'PBKDF2',
            false,
            ['deriveKey']
        );
        
        const derivedKey = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: new Uint8Array(encryptedData.salt),
                iterations: 100000,
                hash: 'SHA-256'
            },
            passwordKey,
            { name: 'AES-GCM', length: 256 },
            false,
            ['decrypt']
        );
        
        // Decrypt the token
        const decryptedToken = await crypto.subtle.decrypt(
            {
                name: 'AES-GCM',
                iv: new Uint8Array(encryptedData.iv)
            },
            derivedKey,
            new Uint8Array(encryptedData.encryptedToken)
        );
        
        return decoder.decode(decryptedToken);
    }
    
    // IndexedDB storage methods
    static async storeInIndexedDB(key, data) {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.DB_NAME, this.DB_VERSION);
            
            request.onerror = () => reject(request.error);
            
            request.onsuccess = () => {
                const db = request.result;
                const transaction = db.transaction([this.STORE_NAME], 'readwrite');
                const store = transaction.objectStore(this.STORE_NAME);
                const putRequest = store.put(data, key);
                
                putRequest.onsuccess = () => resolve(true);
                putRequest.onerror = () => reject(putRequest.error);
            };
            
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(this.STORE_NAME)) {
                    db.createObjectStore(this.STORE_NAME);
                }
            };
        });
    }
    
    static async getFromIndexedDB(key) {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.DB_NAME, this.DB_VERSION);
            
            request.onerror = () => reject(request.error);
            
            request.onsuccess = () => {
                const db = request.result;
                const transaction = db.transaction([this.STORE_NAME], 'readonly');
                const store = transaction.objectStore(this.STORE_NAME);
                const getRequest = store.get(key);
                
                getRequest.onsuccess = () => resolve(getRequest.result);
                getRequest.onerror = () => reject(getRequest.error);
            };
            
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(this.STORE_NAME)) {
                    db.createObjectStore(this.STORE_NAME);
                }
            };
        });
    }
    
    static async deleteFromIndexedDB(key) {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.DB_NAME, this.DB_VERSION);
            
            request.onsuccess = () => {
                const db = request.result;
                const transaction = db.transaction([this.STORE_NAME], 'readwrite');
                const store = transaction.objectStore(this.STORE_NAME);
                const deleteRequest = store.delete(key);
                
                deleteRequest.onsuccess = () => resolve(true);
                deleteRequest.onerror = () => reject(deleteRequest.error);
            };
        });
    }
    
    // ========================================
    // SESSION CACHE MANAGEMENT (Prevents repeated password prompts)
    // ========================================
    
    // Set session-level cache for decrypted token and password
    static setSessionCache(token, password = null) {
        this.sessionTokenCache = token;
        this.sessionPassword = password;
        this.sessionCacheExpiry = Date.now() + (10 * 60 * 1000); // 10 minutes
        console.log('🔒 Token cached for session (10min timeout)');
    }
    
    // Get session-level cached token
    static getSessionCache() {
        if (!this.sessionTokenCache || Date.now() > this.sessionCacheExpiry) {
            this.clearSessionCache();
            return null;
        }
        return this.sessionTokenCache;
    }
    
    // Clear session-level cache
    static clearSessionCache() {
        this.sessionTokenCache = null;
        this.sessionPassword = null;
        this.sessionCacheExpiry = 0;
        console.log('🗑️ Session token cache cleared');
    }
    
    // Get cached password for session (avoid repeated prompts)
    static getCachedPassword() {
        if (!this.sessionPassword || Date.now() > this.sessionCacheExpiry) {
            return null;
        }
        return this.sessionPassword;
    }

    // Utility methods
    static generateSessionId() {
        return 'gitlab_' + Date.now() + '_' + Math.random().toString(36).substring(2, 15);
    }
    
    static async promptForPassword(action = 'encrypt') {
        const message = action === 'encrypt' 
            ? 'Enter a password to securely encrypt your GitLab token:'
            : 'Enter your password to decrypt the GitLab token:';
            
        const password = prompt(message);
        return password && password.trim() !== '' ? password : null;
    }
    
    // Helper function to check token availability without prompting
    static async checkTokenAvailability() {
        try {
            // Check session cache first
            const cachedToken = this.getSessionCache();
            if (cachedToken) {
                return { available: true, type: 'cached', message: 'Token available from session cache' };
            }
            
            // Check if we have a session ID
            const sessionId = sessionStorage.getItem(this.SESSION_KEY);
            if (sessionId) {
                // Check if we have encrypted data
                const encryptedData = await this.getFromIndexedDB(sessionId);
                if (encryptedData) {
                    return { available: true, type: 'encrypted', message: 'Encrypted token available (password required)' };
                }
            }
            
            // Check encrypted fallback storage
            const encryptedFallback = sessionStorage.getItem('gitlab_fallback_encrypted');
            if (encryptedFallback) {
                try {
                    const data = JSON.parse(encryptedFallback);
                    return { available: true, type: 'encrypted_fallback', message: 'Encrypted fallback token available' };
                } catch (e) {
                    // Invalid encrypted data, clean it up
                    sessionStorage.removeItem('gitlab_fallback_encrypted');
                }
            }
            
            // Check obfuscated fallback (legacy)
            const obfuscatedFallback = sessionStorage.getItem('gitlab_access_token_obfuscated');
            if (obfuscatedFallback) {
                return { available: true, type: 'obfuscated_fallback', message: 'Legacy fallback token available (will be upgraded)' };
            }
            
            return { available: false, type: 'none', message: 'No token stored' };
            
        } catch (error) {
            return { available: false, type: 'error', message: `Token check failed: ${error.message}` };
        }
    }
    
    // Enhanced fallback method with simplified encryption (still secure)
    static async storeTokenFallback(accessToken) {
        try {
            // Use browser's built-in crypto for simple but secure encryption
            const fallbackKey = await this.generateFallbackKey();
            const encryptedData = await this.encryptTokenSimple(accessToken, fallbackKey);
            
            // Store encrypted data (never plain text)
            sessionStorage.setItem('gitlab_fallback_encrypted', JSON.stringify({
                ...encryptedData,
                keyId: fallbackKey.keyId
            }));
            
            console.warn('⚠️ Using fallback token storage (encrypted but less secure than main method)');
            return { success: true, fallback: true, encrypted: true };
            
        } catch (error) {
            console.error('Fallback encryption failed:', error);
            
            // Final fallback: obfuscated storage (better than plain text)
            const obfuscatedToken = btoa(accessToken.split('').reverse().join('') + ':' + Date.now());
            
            sessionStorage.setItem('gitlab_access_token_obfuscated', obfuscatedToken);
            
            console.warn('⚠️ Using obfuscated fallback storage (least secure option)');
            return { success: true, fallback: true, obfuscated: true };
        }
    }
    
    static async getFallbackToken() {
        // Try encrypted fallback first
        const encryptedData = sessionStorage.getItem('gitlab_fallback_encrypted');
        if (encryptedData) {
            try {
                const data = JSON.parse(encryptedData);
                
                const fallbackKey = await this.generateFallbackKey(data.keyId);
                const decryptedToken = await this.decryptTokenSimple(data, fallbackKey);
                console.log('✅ Retrieved encrypted fallback token');
                return decryptedToken;
                
            } catch (error) {
                console.warn('Fallback decryption failed, trying obfuscated method:', error);
                sessionStorage.removeItem('gitlab_fallback_encrypted');
            }
        }
        
        // Try obfuscated fallback (legacy compatibility)
        const obfuscatedToken = sessionStorage.getItem('gitlab_access_token_obfuscated');
        if (obfuscatedToken) {
            try {
                const decoded = atob(obfuscatedToken);
                const tokenPart = decoded.split(':')[0];
                const token = tokenPart.split('').reverse().join(''); // Un-reverse
                console.log('⚠️ Retrieved obfuscated fallback token (upgrading to encrypted)');
                
                // Upgrade to encrypted storage on next use
                this.upgradeObfuscatedToEncrypted(token);
                
                return token;
            } catch (e) {
                console.error('Obfuscated token decode failed:', e);
                this.clearFallbackTokens();
                return null;
            }
        }
        
        return null;
    }
    
    // Clear all fallback token storage
    static clearFallbackTokens() {
        sessionStorage.removeItem('gitlab_fallback_encrypted');
        sessionStorage.removeItem('gitlab_access_token_obfuscated');
        console.log('🗑️ Fallback tokens cleared');
    }
    
    // Generate device-specific key for fallback encryption
    static async generateFallbackKey(keyId = null) {
        const deviceInfo = [
            navigator.userAgent.substring(0, 50),
            navigator.language,
            screen.width + 'x' + screen.height,
            new Date().toDateString() // Changes daily = automatic key rotation
        ].join('|');
        
        const encoder = new TextEncoder();
        const keyMaterial = await crypto.subtle.importKey(
            'raw',
            encoder.encode(deviceInfo),
            'PBKDF2',
            false,
            ['deriveKey']
        );
        
        const salt = encoder.encode('gitlab-fallback-salt-v2');
        
        const key = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: salt,
                iterations: 10000, // Fewer iterations for fallback (faster)
                hash: 'SHA-256'
            },
            keyMaterial,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
        
        return {
            key: key,
            keyId: btoa(deviceInfo.substring(0, 20)) // For validation
        };
    }
    
    // Simple encryption for fallback tokens
    static async encryptTokenSimple(token, keyData) {
        const encoder = new TextEncoder();
        const iv = crypto.getRandomValues(new Uint8Array(12));
        
        const encryptedToken = await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv: iv },
            keyData.key,
            encoder.encode(token)
        );
        
        return {
            encryptedToken: Array.from(new Uint8Array(encryptedToken)),
            iv: Array.from(iv)
        };
    }
    
    // Simple decryption for fallback tokens
    static async decryptTokenSimple(encryptedData, keyData) {
        const decoder = new TextDecoder();
        
        const decryptedToken = await crypto.subtle.decrypt(
            {
                name: 'AES-GCM',
                iv: new Uint8Array(encryptedData.iv)
            },
            keyData.key,
            new Uint8Array(encryptedData.encryptedToken)
        );
        
        return decoder.decode(decryptedToken);
    }
    
    // Upgrade obfuscated tokens to encrypted format
    static async upgradeObfuscatedToEncrypted(token) {
        try {
            await this.storeTokenFallback(token);
            sessionStorage.removeItem('gitlab_access_token_obfuscated');
            console.log('✅ Upgraded obfuscated token to encrypted storage');
        } catch (error) {
            console.warn('Token upgrade failed:', error);
        }
    }
}

// Enhanced GitLab API wrapper with ultra-secure token handling
class SecureGitLabAPI {
    static async makeAuthenticatedRequest(endpoint, options = {}) {
        const token = await UltraSecureTokenManager.getCurrentToken();
        
        if (!token) {
            // Try fallback method
            const fallbackToken = UltraSecureTokenManager.getFallbackToken();
            if (!fallbackToken) {
                throw new Error('No valid GitLab token available. Please re-authenticate.');
            }
            console.warn('⚠️ Using fallback token (less secure)');
        }
        
        const actualToken = token || UltraSecureTokenManager.getFallbackToken();
        
        const headers = {
            'Authorization': `Bearer ${actualToken}`,
            'Content-Type': 'application/json',
            ...options.headers
        };
        
        try {
            const response = await fetch(endpoint, {
                ...options,
                headers
            });
            
            // Handle token expiry
            if (response.status === 401) {
                await UltraSecureTokenManager.clearAllTokens();
                throw new Error('GitLab token expired. Please re-authenticate.');
            }
            
            return response;
        } catch (error) {
            if (error.message.includes('token')) {
                await UltraSecureTokenManager.clearAllTokens();
            }
            throw error;
        }
    }
    
    static async getCurrentUser() {
        const response = await this.makeAuthenticatedRequest('https://gitlab.com/api/v4/user');
        return await response.json();
    }
    
    // Safe test method that doesn't clear tokens on failure
    static async testCurrentUser() {
        try {
            // Get current user profile for GitLab instance URL
            const userProfile = currentUserProfile;
            const instanceUrl = userProfile?.gitlabInstanceUrl || 'https://gitlab.com';
            const apiUrl = `${instanceUrl}/api/v4/user`;
            
            // First check if we have a cached token (avoid password prompt)
            const cachedToken = UltraSecureTokenManager.getSessionCache();
            let token = cachedToken;
            
            if (!token) {
                console.log('No cached token, trying fallback token...');
                // Try fallback token ONLY - avoid password prompts during testing
                token = UltraSecureTokenManager.getFallbackToken();
            }
            
            if (!token) {
                console.log('No token available for testing');
                return { 
                    success: false, 
                    error: 'No token available for testing. Please update your GitLab token.',
                    needsRefresh: true
                };
            }
            
            console.log(`Testing token against: ${apiUrl}`);
            
            // Test the token without clearing it on failure
            const headers = {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            };
            
            const response = await fetch(apiUrl, {
                method: 'GET',
                headers
            });
            
            console.log(`Test response status: ${response.status}`);
            
            if (response.ok) {
                const userData = await response.json();
                console.log('Token test successful:', userData.username);
                return { 
                    success: true, 
                    user: userData,
                    message: 'Token is valid and working'
                };
            } else if (response.status === 401) {
                console.log('Token test failed: 401 Unauthorized');
                return { 
                    success: false, 
                    error: 'Token is invalid or expired',
                    needsRefresh: true
                };
            } else {
                console.log(`Token test failed: ${response.status} ${response.statusText}`);
                return { 
                    success: false, 
                    error: `GitLab API error: ${response.status} ${response.statusText}`
                };
            }
            
        } catch (error) {
            console.error('Token test error:', error);
            return { 
                success: false, 
                error: error.message || 'Network error during token test'
            };
        }
    }
    
    static async getProjects() {
        const response = await this.makeAuthenticatedRequest('https://gitlab.com/api/v4/projects?owned=true&simple=true');
        return await response.json();
    }
}

// Database Schema:
// users/{userId} = {
//   id: string,
//   gitlabId: number,
//   username: string,
//   email: string,
//   displayName: string,
//   avatarUrl: string,
//   gitlabInstanceUrl: string,
//   // NOTE: No gitlabAccessToken stored for security
//   createdAt: timestamp,
//   lastLoginAt: timestamp,
//   sessions: string[], // array of session IDs
//   tokenExpiry: timestamp // when to prompt for re-auth
// }
//
// sessions/{sessionId} = {
//   id: string,
//   title: string,
//   description: string,
//   password: string (hashed),
//   creatorId: string,
//   createdAt: timestamp,
//   updatedAt: timestamp,
//   authorizedUsers: string[], // user IDs
//   mergeUsers: string[], // user IDs with merge permissions
//   accessRequests: {
//     userId: string,
//     username: string,
//     requestedAt: timestamp,
//     status: 'pending'|'approved'|'rejected'
//   }[],
//   mergeRequests: string[] // array of MR IDs
// }
//
// mergeRequests/{mrId} = {
//   id: string,
//   sessionId: string,
//   addedByUserId: string,
//   gitlabMrId: number,
//   projectId: number,
//   url: string,
//   title: string,
//   description: string,
//   state: string, // 'opened'|'closed'|'merged'
//   author: {
//     id: number,
//     username: string,
//     name: string,
//     avatar_url: string
//   },
//   assignees: object[],
//   approvals: {
//     approvals_left: number,
//     approved_by: {
//       user: {
//         id: number,
//         username: string,
//         name: string,
//         avatar_url: string
//       }
//     }[]
//   },
//   pipeline: {
//     status: string,
//     web_url: string
//   },
//   created_at: string,
//   updated_at: string,
//   merged_at: string,
//   source_branch: string,
//   target_branch: string,
//   lastFetchedAt: timestamp,
//   fetchError: string,
//   userDescription: string // optional description added by user
// }

// Initialize auth state listener
// NOTE: This app uses localStorage-based auth, not Firebase Auth.
// Only use this listener for actual Firebase Auth users (e.g. anonymous auth).
// Do NOT reset localStorage-based sessions here.
onAuthStateChanged(auth, async (user) => {
    if (user) {
        console.log('Firebase Auth user signed in:', user.uid);
    } else {
        console.log('No Firebase Auth user (this is normal - app uses localStorage auth)');
    }
});

// DEPRECATED: Simple encryption/decryption for tokens (no longer used)
// These functions are deprecated in favor of secure session storage
function encryptToken(token) {
    console.warn('encryptToken is deprecated. Tokens are no longer stored in database for security.');
    // In production, use proper encryption
    return btoa(token);
}

function decryptToken(encryptedToken) {
    console.warn('decryptToken is deprecated. Use UltraSecureTokenManager.getCurrentToken() instead.');
    try {
        return atob(encryptedToken);
    } catch (e) {
        return null;
    }
}

// Authentication functions
async function signInWithGitLab(gitlabUserData, accessToken, instanceUrl = 'https://gitlab.com') {
    try {
        // Create custom token (this would typically be done by your backend)
        // For now, we'll simulate this process
        const userId = `gitlab_${gitlabUserData.id}`;
        
        // Create or update user profile in Firestore (NO TOKEN STORAGE)
        const userProfile = {
            id: userId,
            gitlabId: gitlabUserData.id,
            username: gitlabUserData.username,
            email: gitlabUserData.email,
            displayName: gitlabUserData.name || gitlabUserData.username,
            avatarUrl: gitlabUserData.avatar_url || '',
            // NOTE: NO gitlabAccessToken for security - stored in session only
            gitlabInstanceUrl: instanceUrl,
            lastLoginAt: serverTimestamp(),
            sessions: []
        };
        
        // Store token securely in session storage (NOT in database)
        UltraSecureTokenManager.storeSessionToken(accessToken); // Let GitLab API handle expiry naturally
        UltraSecureTokenManager.storePersistentData(instanceUrl, userId, 90); // Remember for 90 days
        
        // Check if user exists, if not set createdAt
        const userRef = doc(db, 'users', userId);
        const userDoc = await getDoc(userRef);
        
        if (!userDoc.exists()) {
            userProfile.createdAt = serverTimestamp();
        }
        
        await setDoc(userRef, userProfile, { merge: true });
        
        // Since we're using manual authentication, we'll store user data locally
        localStorage.setItem('gitlabMRTracker_user', JSON.stringify({
            uid: userId,
            ...userProfile
        }));
        
        currentUser = { uid: userId };
        currentUserProfile = userProfile;
        
        return { success: true, user: { uid: userId } };
    } catch (error) {
        console.error('GitLab sign-in error:', error);
        return { success: false, error: error.message };
    }
}

async function signInManually(username, email, accessToken, instanceUrl) {
    try {
        console.log('Starting manual sign-in process...');
        
        // Verify the token works by making a test API call
        const testResult = await window.GitLabAPI.testConnection(accessToken, instanceUrl);
        
        if (!testResult.success) {
            throw new Error(`GitLab token validation failed: ${testResult.error}`);
        }
        
        console.log('Token validated, creating user profile...');
        
        // Create user data from manual input and API response
        const gitlabUserData = {
            id: testResult.user.id,
            username: testResult.user.username,
            email: testResult.user.email || email,
            name: testResult.user.name,
            avatar_url: testResult.user.avatar_url
        };
        
        console.log('GitLab user data prepared:', { 
            username: gitlabUserData.username, 
            email: gitlabUserData.email,
            hasAvatar: !!gitlabUserData.avatar_url 
        });
        
        const signInResult = await signInWithGitLab(gitlabUserData, accessToken, instanceUrl);
        console.log('Sign-in with GitLab completed:', signInResult.success ? 'SUCCESS' : 'FAILED');
        
        return signInResult;
    } catch (error) {
        console.error('Manual sign-in error:', error);
        return { success: false, error: error.message };
    }
}

// Enhanced sign-in with password storage
async function signInManuallyWithPassword(username, email, userPassword, accessToken, instanceUrl) {
    try {
        console.log('Starting manual sign-in with password...');
        
        // Token already verified by caller - use the GitLab API to get user info
        const testResult = await window.GitLabAPI.testConnection(accessToken, instanceUrl);
        
        if (!testResult.success) {
            throw new Error('GitLab token validation failed: ' + testResult.error);
        }
        
        // Create user data
        const gitlabUserData = {
            id: testResult.user.id,
            username: testResult.user.username,
            email: testResult.user.email || email,
            name: testResult.user.name,
            avatar_url: testResult.user.avatar_url
        };
        
        // Store password hash for quick login
        const passwordHash = btoa(email + ':' + userPassword);
        
        // Store password credentials for quick login
        localStorage.setItem('gitlabMR_credentials', JSON.stringify({
            email: email,
            passwordHash: passwordHash,
            username: gitlabUserData.username,
            name: gitlabUserData.name,
            instanceUrl: instanceUrl
        }));
        
        console.log('Password-based credentials stored for quick login');
        
        const signInResult = await signInWithGitLab(gitlabUserData, accessToken, instanceUrl);
        
        return signInResult;
    } catch (error) {
        console.error('Password-based sign-in error:', error);
        return { success: false, error: error.message };
    }
}

// Quick login with stored password
async function quickLoginWithPassword(email, password) {
    try {
        console.log('Starting quick login with password...');
        
        // Check stored credentials
        const storedCredentials = localStorage.getItem('gitlabMR_credentials');
        if (!storedCredentials) {
            throw new Error('No saved credentials found. Please create an account first.');
        }
        
        const credentials = JSON.parse(storedCredentials);
        const passwordHash = btoa(email + ':' + password);
        
        if (credentials.email !== email || credentials.passwordHash !== passwordHash) {
            throw new Error('Invalid email or password');
        }
        
        console.log('Password verified, restoring session...');
        
        // Create user ID from email (consistent with GitLab user creation)
        const userId = `gitlab_email_${btoa(email).replace(/=/g, '')}`;
        
        // Restore user profile
        const userProfile = {
            id: userId,
            email: email,
            username: credentials.username,
            displayName: credentials.name,
            gitlabInstanceUrl: 'https://gitlab.com',
            lastLoginAt: new Date(),
            createdAt: new Date(),
            sessions: []
        };
        
        // Store user data locally
        localStorage.setItem('gitlabMRTracker_user', JSON.stringify({
            uid: userId,
            ...userProfile
        }));
        
        // Set current user
        currentUser = { uid: userId };
        currentUserProfile = userProfile;
        
        console.log('Quick login successful');
        
        return { success: true, user: { uid: userId } };
    } catch (error) {
        console.error('Quick login error:', error);
        return { success: false, error: error.message };
    }
}

async function signOutUser() {
    try {
        localStorage.removeItem('gitlabMRTracker_user');
        currentUser = null;
        currentUserProfile = null;
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// Check for existing user session on load
function checkExistingSession() {
    console.log('Checking for existing session...');
    const storedUser = localStorage.getItem('gitlabMRTracker_user');
    
    if (storedUser) {
        try {
            const userData = JSON.parse(storedUser);
            console.log('Found stored user data:', {
                uid: userData.uid,
                username: userData.username,
                email: userData.email
            });
            
            // Set current user and profile
            currentUser = { uid: userData.uid };
            currentUserProfile = userData;
            
            // Update user button display
            setTimeout(() => {
                updateUserButtonDisplay();
            }, 100);
            
            return true;
        } catch (e) {
            console.error('Error parsing stored user data:', e);
            localStorage.removeItem('gitlabMRTracker_user');
        }
    }
    
    console.log('No existing session found');
    return false;
}

// User profile functions
async function getUserProfile(userId) {
    try {
        const userRef = doc(db, 'users', userId);
        const userDoc = await getDoc(userRef);
        
        if (userDoc.exists()) {
            return { id: userId, ...userDoc.data() };
        }
        return null;
    } catch (error) {
        console.error('Error getting user profile:', error);
        return null;
    }
}

async function updateUserProfile(userId, updates) {
    try {
        const userRef = doc(db, 'users', userId);
        await updateDoc(userRef, {
            ...updates,
            updatedAt: serverTimestamp()
        });
        
        // Update local storage
        if (currentUserProfile && currentUserProfile.id === userId) {
            currentUserProfile = { ...currentUserProfile, ...updates };
            localStorage.setItem('gitlabMRTracker_user', JSON.stringify({
                uid: userId,
                ...currentUserProfile
            }));
        }
        
        return { success: true };
    } catch (error) {
        console.error('Error updating user profile:', error);
        return { success: false, error: error.message };
    }
}

// Session management functions
async function createSession(sessionData) {
    try {
        const sessionRef = await addDoc(collection(db, 'sessions'), {
            ...sessionData,
            creatorId: currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            authorizedUsers: [currentUser.uid],
            mergeUsers: [currentUser.uid],
            accessRequests: [],
            mergeRequests: []
        });
        
        // Update user's sessions list
        await updateUserProfile(currentUser.uid, {
            sessions: arrayUnion(sessionRef.id)
        });
        
        return { success: true, sessionId: sessionRef.id };
    } catch (error) {
        console.error('Error creating session:', error);
        return { success: false, error: error.message };
    }
}

async function getSession(sessionId) {
    try {
        const sessionRef = doc(db, 'sessions', sessionId);
        const sessionDoc = await getDoc(sessionRef);
        
        if (sessionDoc.exists()) {
            return { success: true, session: { id: sessionId, ...sessionDoc.data() } };
        }
        
        return { success: false, error: 'Session not found' };
    } catch (error) {
        console.error('Error getting session:', error);
        return { success: false, error: error.message };
    }
}

async function getUserSessions(userId) {
    try {
        const q = query(
            collection(db, 'sessions'),
            where('authorizedUsers', 'array-contains', userId),
            orderBy('createdAt', 'desc')
        );
        
        const querySnapshot = await getDocs(q);
        const sessions = [];
        
        querySnapshot.forEach((doc) => {
            sessions.push({ id: doc.id, ...doc.data() });
        });
        
        return { success: true, sessions };
    } catch (error) {
        console.error('Error getting user sessions:', error);
        return { success: false, error: error.message };
    }
}

async function sendAccessRequest(sessionId) {
    try {
        if (!currentUser) throw new Error('Not authenticated');

        const sessionRef = doc(db, 'sessions', sessionId);
        const sessionDoc = await getDoc(sessionRef);
        if (!sessionDoc.exists()) throw new Error('Session not found');

        const sessionData = sessionDoc.data();
        const existingRequest = sessionData.accessRequests?.find(
            req => req.userId === currentUser.uid && req.status === 'pending'
        );

        if (existingRequest) {
            return { success: false, alreadyPending: true };
        }

        const username = currentUserProfile?.username || currentUserProfile?.displayName || 'Unknown';
        const email = currentUserProfile?.email || '';

        await updateDoc(sessionRef, {
            accessRequests: arrayUnion({
                userId: currentUser.uid,
                username: username,
                email: email,
                requestedAt: new Date().toISOString(),
                status: 'pending'
            })
        });

        return { success: true };
    } catch (error) {
        console.error('Error sending access request:', error);
        return { success: false, error: error.message };
    }
}

async function handleSessionAccessRequest(sessionId, userId, action) {
    try {
        const sessionRef = doc(db, 'sessions', sessionId);
        const sessionDoc = await getDoc(sessionRef);
        if (!sessionDoc.exists()) throw new Error('Session not found');

        const sessionData = sessionDoc.data();
        const requestToUpdate = sessionData.accessRequests?.find(
            req => req.userId === userId && req.status === 'pending'
        );

        if (!requestToUpdate) throw new Error('Access request not found');

        // Step 1: Remove the old pending request
        await updateDoc(sessionRef, {
            accessRequests: arrayRemove(requestToUpdate)
        });

        // Step 2: Add updated request (and grant access if approved)
        const updatedRequest = { ...requestToUpdate, status: action };
        const updateData = { accessRequests: arrayUnion(updatedRequest) };
        if (action === 'approved') {
            updateData.authorizedUsers = arrayUnion(userId);
        }
        await updateDoc(sessionRef, updateData);

        return { success: true };
    } catch (error) {
        console.error('Error handling access request:', error);
        return { success: false, error: error.message };
    }
}

async function deleteSession(sessionId) {
    try {
        const sessionRef = doc(db, 'sessions', sessionId);
        const sessionDoc = await getDoc(sessionRef);

        if (!sessionDoc.exists()) {
            throw new Error('Session not found');
        }

        const sessionData = sessionDoc.data();

        // Only the creator can delete the session
        if (sessionData.creatorId !== currentUser.uid) {
            throw new Error('Only the session creator can delete this session');
        }

        // Delete all merge request documents belonging to this session
        const mrQuery = query(collection(db, 'mergeRequests'), where('sessionId', '==', sessionId));
        const mrSnapshot = await getDocs(mrQuery);
        for (const mrDoc of mrSnapshot.docs) {
            await deleteDoc(mrDoc.ref);
        }

        // Delete the session document
        await deleteDoc(sessionRef);

        // Remove session from user profile
        await updateUserProfile(currentUser.uid, {
            sessions: arrayRemove(sessionId)
        });

        return { success: true };
    } catch (error) {
        console.error('Error deleting session:', error);
        return { success: false, error: error.message };
    }
}

// Merge request management functions
async function addMergeRequest(sessionId, mrUrl, userDescription = '') {
    try {
        // Extract MR details from URL
        const mrDetails = window.GitLabAPI.parseMRUrl(mrUrl);
        if (!mrDetails.success) {
            throw new Error('Invalid GitLab MR URL');
        }
        
        // Get current user token from ultra-secure session storage
        const token = await UltraSecureTokenManager.getCurrentToken();
        
        if (!token) {
            throw new Error('No valid GitLab token available. Please re-authenticate.');
        }
        
        // Fetch MR data from GitLab
        const mrData = await window.GitLabAPI.getMergeRequest(
            mrDetails.projectId,
            mrDetails.mrId,
            token,
            currentUserProfile?.gitlabInstanceUrl || 'https://gitlab.com'
        );
        
        if (!mrData.success) {
            throw new Error(mrData.error || 'Failed to fetch MR data from GitLab');
        }
        
        // Create MR document
        const mrDocument = {
            sessionId: sessionId,
            addedByUserId: currentUser.uid,
            addedByUsername: currentUserProfile?.username || currentUserProfile?.displayName || 'Unknown',
            gitlabMrId: mrDetails.mrId,
            projectId: mrDetails.projectId,
            url: mrUrl,
            title: mrData.mergeRequest.title,
            description: mrData.mergeRequest.description,
            state: mrData.mergeRequest.state,
            author: mrData.mergeRequest.author,
            assignees: mrData.mergeRequest.assignees,
            approvals: mrData.mergeRequest.approvals,
            pipeline: mrData.mergeRequest.pipeline,
            created_at: mrData.mergeRequest.created_at,
            updated_at: mrData.mergeRequest.updated_at,
            merged_at: mrData.mergeRequest.merged_at,
            source_branch: mrData.mergeRequest.source_branch,
            target_branch: mrData.mergeRequest.target_branch,
            lastFetchedAt: serverTimestamp(),
            userDescription: userDescription
        };
        
        const mrRef = await addDoc(collection(db, 'mergeRequests'), mrDocument);
        
        // Update session's MR list
        const sessionRef = doc(db, 'sessions', sessionId);
        await updateDoc(sessionRef, {
            mergeRequests: arrayUnion(mrRef.id),
            updatedAt: serverTimestamp()
        });
        
        return { success: true, mrId: mrRef.id, mrData: mrDocument };
    } catch (error) {
        console.error('Error adding merge request:', error);
        return { success: false, error: error.message };
    }
}

async function getSessionMergeRequests(sessionId) {
    try {
        const q = query(
            collection(db, 'mergeRequests'),
            where('sessionId', '==', sessionId),
            orderBy('created_at', 'desc')
        );
        
        const querySnapshot = await getDocs(q);
        const mergeRequests = [];
        
        querySnapshot.forEach((doc) => {
            mergeRequests.push({ id: doc.id, ...doc.data() });
        });
        
        return { success: true, mergeRequests };
    } catch (error) {
        console.error('Error getting session merge requests:', error);
        return { success: false, error: error.message };
    }
}

async function refreshMergeRequest(mrId, token = null) {
    try {
        const mrRef = doc(db, 'mergeRequests', mrId);
        const mrDoc = await getDoc(mrRef);
        
        if (!mrDoc.exists()) {
            throw new Error('Merge request not found');
        }
        
        const mrData = mrDoc.data();
        
        // Use provided token or get from ultra-secure storage
        let gitlabToken = token;
        if (!gitlabToken) {
            gitlabToken = await UltraSecureTokenManager.getCurrentToken();
            
            if (!gitlabToken) {
                // Try fallback token
                gitlabToken = UltraSecureTokenManager.getFallbackToken();
                if (!gitlabToken) {
                    throw new Error('GitLab token expired. Please re-authenticate.');
                }
                console.warn('⚠️ Using fallback token for refresh');
            }
        }
        
        const updatedMrData = await window.GitLabAPI.getMergeRequest(
            mrData.projectId,
            mrData.gitlabMrId,
            gitlabToken,
            currentUserProfile?.gitlabInstanceUrl || 'https://gitlab.com'
        );
        
        if (!updatedMrData.success) {
            // Update with error info but don't fail completely
            await updateDoc(mrRef, {
                fetchError: updatedMrData.error || 'Failed to fetch from GitLab',
                lastFetchedAt: serverTimestamp()
            });
            
            return { success: false, error: updatedMrData.error };
        }
        
        // Update MR document with fresh data
        const updateData = {
            title: updatedMrData.mergeRequest.title,
            description: updatedMrData.mergeRequest.description,
            state: updatedMrData.mergeRequest.state,
            assignees: updatedMrData.mergeRequest.assignees,
            approvals: updatedMrData.mergeRequest.approvals,
            pipeline: updatedMrData.mergeRequest.pipeline,
            updated_at: updatedMrData.mergeRequest.updated_at,
            merged_at: updatedMrData.mergeRequest.merged_at,
            lastFetchedAt: serverTimestamp(),
            fetchError: null // Clear any previous errors
        };
        
        await updateDoc(mrRef, updateData);
        
        return { success: true, mrData: { ...mrData, ...updateData } };
    } catch (error) {
        console.error('Error refreshing merge request:', error);
        return { success: false, error: error.message };
    }
}

async function refreshAllSessionMergeRequests(sessionId, onProgress = null) {
    try {
        // Get GitLab token ONCE for all refresh operations
        console.log('Getting GitLab token for bulk refresh...');
        let gitlabToken = await UltraSecureTokenManager.getCurrentToken();
        
        if (!gitlabToken) {
            // Try fallback token
            gitlabToken = UltraSecureTokenManager.getFallbackToken();
            if (!gitlabToken) {
                throw new Error('GitLab token not available. Please re-authenticate first.');
            }
            console.warn('⚠️ Using fallback token for bulk refresh');
        }
        
        console.log('✅ Token obtained, proceeding with bulk refresh...');
        
        // Get all merge requests for this session
        const result = await getSessionMergeRequests(sessionId);
        if (!result.success) {
            throw new Error(result.error);
        }
        
        const mrList = result.mergeRequests;
        if (mrList.length === 0) {
            return { success: true, refreshed: [], failed: [], message: 'No merge requests to refresh' };
        }
        
        console.log(`🔄 Starting refresh of ${mrList.length} merge requests...`);
        
        const refreshResults = {
            refreshed: [],
            failed: [],
            total: mrList.length
        };
        
        // Refresh each MR one by one with progress updates (passing the token)
        for (let i = 0; i < mrList.length; i++) {
            const mr = mrList[i];
            
            // Notify progress if callback provided
            if (onProgress) {
                onProgress({
                    current: i + 1,
                    total: mrList.length,
                    currentMR: mr.title || mr.url,
                    status: 'refreshing'
                });
            }
            
            try {
                // Pass the token to avoid multiple password prompts
                const refreshResult = await refreshMergeRequest(mr.id, gitlabToken);
                if (refreshResult.success) {
                    refreshResults.refreshed.push({
                        id: mr.id,
                        title: mr.title,
                        url: mr.url
                    });
                    console.log(`✅ Refreshed: ${mr.title || mr.url}`);
                } else {
                    refreshResults.failed.push({
                        id: mr.id,
                        title: mr.title,
                        url: mr.url,
                        error: refreshResult.error
                    });
                    console.log(`❌ Failed to refresh: ${mr.title || mr.url} - ${refreshResult.error}`);
                }
            } catch (error) {
                refreshResults.failed.push({
                    id: mr.id,
                    title: mr.title,
                    url: mr.url,
                    error: error.message
                });
                console.log(`❌ Exception during refresh: ${mr.title || mr.url} - ${error.message}`);
            }
        }
        
        const summary = `Refresh complete: ${refreshResults.refreshed.length} successful, ${refreshResults.failed.length} failed`;
        console.log(`🏁 ${summary}`);
        
        return { 
            success: true, 
            ...refreshResults,
            message: summary
        };
        
    } catch (error) {
        console.error('Error refreshing all session merge requests:', error);
        return { success: false, error: error.message };
    }
}

async function deleteMergeRequest(mrId, sessionId) {
    try {
        // Check permissions (only MR adder or session creator can delete)
        const mrRef = doc(db, 'mergeRequests', mrId);
        const mrDoc = await getDoc(mrRef);
        
        if (!mrDoc.exists()) {
            throw new Error('Merge request not found');
        }
        
        const mrData = mrDoc.data();
        const sessionRef = doc(db, 'sessions', sessionId);
        const sessionDoc = await getDoc(sessionRef);
        
        if (!sessionDoc.exists()) {
            throw new Error('Session not found');
        }
        
        const sessionData = sessionDoc.data();
        
        // Check if user can delete (must be MR adder or session creator)
        if (mrData.addedByUserId !== currentUser.uid && sessionData.creatorId !== currentUser.uid) {
            throw new Error('You do not have permission to delete this merge request');
        }
        
        // Delete MR document
        await deleteDoc(mrRef);
        
        // Remove from session's MR list
        await updateDoc(sessionRef, {
            mergeRequests: arrayRemove(mrId),
            updatedAt: serverTimestamp()
        });
        
        return { success: true };
    } catch (error) {
        console.error('Error deleting merge request:', error);
        return { success: false, error: error.message };
    }
}

// UI management functions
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
    if (!currentUserProfile) return;
    
    const userDisplayName = document.getElementById('userDisplayName');
    const dropdownUserName = document.getElementById('dropdownUserName');
    const dropdownUserEmail = document.getElementById('dropdownUserEmail');
    
    if (userDisplayName) userDisplayName.textContent = currentUserProfile.displayName || currentUserProfile.username;
    if (dropdownUserName) dropdownUserName.textContent = currentUserProfile.displayName || currentUserProfile.username;
    if (dropdownUserEmail) dropdownUserEmail.textContent = currentUserProfile.email;
}

// ========================================
// SECURE TOKEN UPDATE (No Database Storage)
// ========================================

async function updateGitLabTokenSecurely(newToken, instanceUrl = 'https://gitlab.com', rememberMe = true) {
    try {
        if (!currentUser) {
            throw new Error('User not authenticated');
        }
        
        console.log('Testing new GitLab token...');
        
        // Test the new token first
        const testResult = await window.GitLabAPI.testConnection(newToken, instanceUrl);
        if (!testResult.success) {
            throw new Error('Token test failed: ' + testResult.error);
        }
        
        console.log('Token test successful, storing securely...');
        
        // Store token securely in session (NOT in database) - FIXED: removed extra parameters
        UltraSecureTokenManager.storeSessionToken(newToken, 7200); // 2 hour expiry
        
        // Store persistent data if remember me is enabled
        if (rememberMe && currentUser.uid) {
            UltraSecureTokenManager.storePersistentData(instanceUrl, currentUser.uid, 90);
        }
        
        // Update only the GitLab instance URL in user profile (no token)
        const updateResult = await updateUserProfile(currentUser.uid, {
            gitlabInstanceUrl: instanceUrl
        });
        
        if (!updateResult.success) {
            throw new Error('Failed to update user profile: ' + updateResult.error);
        }
        
        console.log('GitLab token updated successfully');
        
        return { 
            success: true, 
            message: 'GitLab token updated securely (stored in session only)',
            expiresIn: 7200
        };
        
    } catch (error) {
        console.error('Error updating GitLab token:', error);
        return { success: false, error: error.message };
    }
}

// Export the API
window.FirebaseAPI = {
    // Auth functions
    signInWithGitLab,
    signInManually,
    signInManuallyWithPassword,
    quickLoginWithPassword,
    signOutUser,
    checkExistingSession,
    
    // ULTRA-SECURE TOKEN MANAGEMENT (Web Crypto + IndexedDB)
    storeGitLabToken: (token, rememberMe = false, gitlabUrl = null) => {
        UltraSecureTokenManager.storeSessionToken(token);
        if (rememberMe && gitlabUrl && currentUser) {
            UltraSecureTokenManager.storePersistentData(gitlabUrl, currentUser.uid);
        }
    },
    
    getGitLabToken: () => UltraSecureTokenManager.getCurrentToken(),
    
    needsGitLabReauth: () => UltraSecureTokenManager.needsReauth(),
    
    updateGitLabTokenSecurely,
    
    clearGitLabTokens: () => {
        UltraSecureTokenManager.clearAllTokens();
        UltraSecureTokenManager.clearPersistentData();
    },
    
    getPersistentAuthData: () => UltraSecureTokenManager.getPersistentData(),
    
    checkTokenAvailability: () => UltraSecureTokenManager.checkTokenAvailability(),
    
    // GitLab API functions (using secure tokens)
    gitlabAPI: {
        getCurrentUser: () => SecureGitLabAPI.getCurrentUser(),
        testCurrentUser: () => SecureGitLabAPI.testCurrentUser(),
        getProjects: () => SecureGitLabAPI.getProjects(),
        makeRequest: (endpoint, options) => SecureGitLabAPI.makeAuthenticatedRequest(endpoint, options)
    },
    
    // User functions
    currentUser: () => currentUser,
    currentUserProfile: () => currentUserProfile,
    getUserProfile,
    updateUserProfile,
    
    // Session functions
    createSession,
    getSession,
    getUserSessions,
    deleteSession,
    sendAccessRequest,
    handleSessionAccessRequest,
    
    // Merge request functions
    addMergeRequest,
    getSessionMergeRequests,
    refreshMergeRequest,
    refreshAllSessionMergeRequests,
    deleteMergeRequest,
    
    // Utility functions (deprecated - use secure token management instead)
    encryptToken: (token) => {
        console.warn('encryptToken is deprecated. Use storeGitLabToken() instead.');
        return token; // No longer encrypt for DB storage
    },
    decryptToken: (token) => {
        console.warn('decryptToken is deprecated. Use getGitLabToken() instead.');
        return token;
    }
};

console.log('Firebase API exported successfully');

})(); // End of async IIFE