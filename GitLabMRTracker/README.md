# GitLab MR Tracker 🦊

A comprehensive merge request tracking system with real-time GitLab integration, user authentication, and collaborative session management.

## Features 🚀

- **GitLab Integration**: Real-time MR status tracking, approval detection, and pipeline monitoring
- **User Authentication**: GitLab OAuth2 and manual token-based authentication
- **Session Management**: Create and manage multiple tracking sessions with password protection
- **Real-time Updates**: Automatic MR data synchronization from GitLab API
- **Access Control**: Fine-grained user permissions and approval workflow
- **Responsive Design**: Works seamlessly on desktop and mobile devices
- **Theme Customization**: Personalize colors while maintaining GitLab branding
- **Secure Token Storage**: Encrypted GitLab access token management

## GitLab Integration Features 📊

### Automatic Data Fetching
- **MR Status**: Open, closed, merged states
- **Approvals**: Real-time approval tracking with user details
- **Pipeline Status**: Success, failed, running, pending states
- **Assignees**: Track who's responsible for the MR
- **Branch Information**: Source and target branch details
- **Timestamps**: Creation, update, and merge times

### User Permissions
- **Session Creator**: Full control over session and all MRs
- **MR Adder**: Can remove only their own added MRs
- **Authorized Users**: Can view and add MRs to sessions
- **Approval-based Access**: New users require creator approval

## Quick Start 🏁

### Prerequisites
- Firebase project with Firestore enabled
- GitLab account and access token
- Modern web browser
- Web server for development

### Setup

1. **Clone or download** this repository
2. **Configure Firebase** (see [Firebase Setup](#firebase-setup))
3. **Update Firebase configuration** in `firebase-config.js`
4. **Serve the application** using a web server

### Development Server

```bash
# Python 3
python -m http.server 8000

# Node.js (if you have npx)
npx serve .

# PHP
php -S localhost:8000
```

Then open http://localhost:8000 in your browser.

## Firebase Setup 🔧

### 1. Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" and follow the setup wizard
3. Enable **Firestore Database** in production mode
4. Enable **Authentication** (optional for OAuth)

### 2. Configure Authentication

**Option A: GitLab OAuth (Recommended)**
1. In Firebase Console → Authentication → Sign-in method
2. Enable "Custom" provider for GitLab OAuth
3. Set up GitLab OAuth application in your GitLab instance
4. Configure redirect URLs

**Option B: Manual Token Entry**
- Users enter their GitLab credentials and access token manually
- Works with any GitLab instance (gitlab.com or self-hosted)

### 3. Update Configuration

Edit `firebase-config.js` and replace the configuration object:

```javascript
const firebaseConfig = {
  apiKey: "your-api-key-here",
  authDomain: "your-project-id.firebaseapp.com",
  databaseURL: "https://your-project-id-default-rtdb.region.firebasedatabase.app",
  projectId: "your-project-id",
  storageBucket: "your-project-id.firebasestorage.app",
  messagingSenderId: "your-sender-id",
  appId: "your-app-id",
  measurementId: "your-measurement-id"
};
```

### 4. Deploy Firestore Rules

```bash
firebase deploy --only firestore:rules
firebase deploy --only firestore:indexes
```

## GitLab Access Token Setup 🔑

### Creating a Personal Access Token

1. **In GitLab**: Go to User Settings → Access Tokens
2. **Create new token** with these scopes:
   - `api` - Full API access
   - `read_user` - Read user information
   - `read_repository` - Read repository information
3. **Copy the token** - you won't see it again!
4. **Enter in app** - Use the manual authentication or store securely

### Required Permissions
- Access to repositories containing the merge requests
- Permission to read merge request approvals
- Access to pipeline information

## How to Use 📖

### 1. Authentication
- **GitLab OAuth**: Click "Sign in with GitLab" (if configured)
- **Manual Setup**: Enter GitLab credentials and access token
- **Token Management**: Update token anytime via user menu

### 2. Creating Sessions
1. Enter a **session title** and optional description
2. Set a **password** for session access
3. Click "Create Session"
4. Share the session URL with team members

### 3. Adding Merge Requests
1. Open a session
2. Click "➕ Add GitLab Merge Request"
3. Paste the **full GitLab MR URL**
4. Add optional description/notes
5. The app automatically fetches MR details from GitLab

### 4. Managing Access
- **Session creators** see access requests and can approve/reject
- **New users** need approval before accessing sessions
- **Authorized users** can add MRs and view all session data

### 5. Monitoring MRs
- **Auto-refresh**: MR data updates every 5 minutes
- **Manual refresh**: Click refresh button on individual MRs or all at once
- **Real-time status**: See approvals, pipeline status, and merge state
- **Detailed view**: Click "🔍" for comprehensive MR information

## Database Structure 🗄️

### Users Collection
```javascript
{
  id: "gitlab_123456",
  gitlabId: 123456,
  username: "johndoe",
  email: "john@example.com",
  displayName: "John Doe",
  avatarUrl: "https://gitlab.com/uploads/user/avatar/123456/avatar.png",
  gitlabAccessToken: "encrypted_token",
  gitlabInstanceUrl: "https://gitlab.com",
  createdAt: timestamp,
  lastLoginAt: timestamp
}
```

### Sessions Collection
```javascript
{
  id: "session_id",
  title: "Sprint 24 MRs",
  description: "Track all MRs for current sprint",
  password: "hashed_password",
  creatorId: "gitlab_123456",
  authorizedUsers: ["gitlab_123456", "gitlab_789012"],
  mergeUsers: ["gitlab_123456"],
  accessRequests: [],
  mergeRequests: ["mr_id_1", "mr_id_2"],
  createdAt: timestamp,
  updatedAt: timestamp
}
```

### Merge Requests Collection
```javascript
{
  id: "mr_id",
  sessionId: "session_id",
  addedByUserId: "gitlab_123456",
  gitlabMrId: 42,
  projectId: 1234,
  url: "https://gitlab.com/group/project/-/merge_requests/42",
  title: "Add new feature",
  state: "opened",
  author: { /* GitLab user object */ },
  approvals: { /* GitLab approvals object */ },
  pipeline: { /* GitLab pipeline object */ },
  lastFetchedAt: timestamp,
  userDescription: "Important feature for Q4"
}
```

## API Integration 🔌

The app integrates with GitLab API v4 to fetch:

- **Merge Request Details**: `/api/v4/projects/:id/merge_requests/:merge_request_iid`
- **Approval Information**: `/api/v4/projects/:id/merge_requests/:merge_request_iid/approvals`
- **Pipeline Status**: `/api/v4/projects/:id/pipelines/:pipeline_id`
- **User Information**: `/api/v4/user` and `/api/v4/users/:id`

## Security Features 🔒

- **Token Encryption**: GitLab access tokens are encrypted before storage
- **Firestore Rules**: Database access controlled by authentication state
- **Permission Checks**: Multi-layer permission validation
- **Secure Communication**: All API calls use HTTPS
- **No Plain Text Storage**: Passwords and tokens are properly secured

## Deployment 🚀

### Firebase Hosting

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login to Firebase
firebase login

# Initialize project (if not done)
firebase init

# Deploy
firebase deploy
```

### Custom Server

1. Upload all files to your web server
2. Ensure HTTPS is enabled (required for some browser features)
3. Configure Firebase project settings
4. Update any hardcoded URLs

## Customization 🎨

### Theme Colors
- Click the 🎨 button to open theme customizer
- Adjust primary and secondary colors
- Changes persist across browser sessions
- Reset to GitLab orange theme anytime

### Adding Features
- Modify `gitlab-api.js` for additional GitLab API endpoints
- Update `firebase-config.js` for new database collections
- Extend `style.css` for custom styling
- Add new pages by following existing patterns

## Troubleshooting 🔧

### Common Issues

**"Invalid GitLab token"**
- Check token permissions (needs `api` and `read_user` scopes)
- Verify GitLab instance URL is correct
- Ensure token hasn't expired

**"Failed to fetch MR data"**
- Verify you have access to the repository
- Check if MR URL format is correct
- Ensure GitLab instance is accessible

**"Session not found"**
- Verify session URL and ID
- Check if you have access permissions
- Contact session creator for access

**"Database connection error"**
- Check Firebase configuration
- Verify Firestore rules are deployed
- Ensure internet connection is stable

### Debug Mode

Open browser developer tools (F12) and check the Console tab for detailed error messages.

## Contributing 🤝

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

### Code Style
- Use consistent indentation (2 spaces)
- Follow existing naming conventions
- Add comments for complex logic
- Test on multiple browsers

## License 📄

This project is open source and available under the [MIT License](LICENSE).

## Support 💬

For questions, issues, or feature requests:

1. Check the troubleshooting section
2. Search existing issues
3. Create a new issue with detailed information
4. Include browser version and error messages

---

**Built with ❤️ for the GitLab community**

This tool helps development teams track merge requests efficiently while maintaining the collaborative spirit of GitLab. Happy tracking! 🦊