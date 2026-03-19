# Firebase Setup Guide for GitLab MR Tracker

This guide will walk you through setting up Firebase for the GitLab MR Tracker application.

## Step 1: Create Firebase Project

1. **Go to Firebase Console**
   - Visit [https://console.firebase.google.com/](https://console.firebase.google.com/)
   - Sign in with your Google account

2. **Create New Project**
   - Click "Add project" or "Create a project"
   - Enter project name (e.g., "gitlab-mr-tracker")
   - Accept terms and click "Continue"
   - Choose whether to enable Google Analytics (optional)
   - Click "Create project"

## Step 2: Enable Firestore Database

1. **Navigate to Firestore**
   - In Firebase Console, click "Firestore Database" in left sidebar
   - Click "Create database"

2. **Choose Security Rules**
   - Select "Start in production mode" (recommended)
   - Click "Next"

3. **Select Location**
   - Choose a location closest to your users
   - Click "Done"

## Step 3: Get Firebase Configuration

1. **Go to Project Settings**
   - Click the gear icon next to "Project Overview"
   - Select "Project settings"

2. **Add Web App**
   - Scroll down to "Your apps" section
   - Click "Web" icon (</>)
   - Enter app nickname (e.g., "GitLab MR Tracker")
   - Check "Also set up Firebase Hosting" (optional)
   - Click "Register app"

3. **Copy Configuration**
   - Copy the `firebaseConfig` object
   - You'll need this for the next step

## Step 4: Update Application Configuration

1. **Open firebase-config.js**
   - Open the `firebase-config.js` file in your project

2. **Replace Configuration**
   ```javascript
   // Replace this section with your config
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

## Step 5: Set Up Firestore Security Rules

1. **Install Firebase CLI** (if not already installed)
   ```bash
   npm install -g firebase-tools
   ```

2. **Login to Firebase**
   ```bash
   firebase login
   ```

3. **Initialize Firebase in Your Project**
   ```bash
   cd path/to/your/project
   firebase init
   ```
   - Select "Firestore" and "Hosting" (if desired)
   - Choose your Firebase project
   - Accept default file names

4. **Deploy Firestore Rules**
   ```bash
   firebase deploy --only firestore:rules
   firebase deploy --only firestore:indexes
   ```

## Step 6: (Optional) Set Up Authentication

For GitLab OAuth integration:

1. **Enable Authentication**
   - Go to Firebase Console → Authentication
   - Click "Get started"
   - Go to "Sign-in method" tab

2. **Configure Custom Provider**
   - Click "Add new provider"
   - Select "Custom"
   - Configure for GitLab OAuth

3. **Add Authorized Domains**
   - Add your domain to authorized domains list
   - Add `localhost` for development

## Step 7: (Optional) Set Up Firebase Hosting

1. **Deploy to Firebase Hosting**
   ```bash
   firebase deploy --only hosting
   ```

2. **Your app will be available at:**
   - `https://your-project-id.web.app`
   - `https://your-project-id.firebaseapp.com`

## Testing Your Setup

1. **Start Local Server**
   ```bash
   # Python 3
   python -m http.server 8000
   
   # OR Node.js
   npx serve .
   ```

2. **Open in Browser**
   - Go to `http://localhost:8000`
   - Check browser console for errors
   - Try creating an account with manual GitLab setup

## Troubleshooting

### Common Issues

**"Firebase not initialized" Error**
- Check that `firebase-config.js` has correct configuration
- Verify Firebase project ID matches
- Ensure Firestore is enabled in Firebase Console

**"Permission denied" Errors**
- Deploy Firestore rules: `firebase deploy --only firestore:rules`
- Check that rules allow read/write for authenticated users

**"Invalid origin" Errors**
- Add your domain to authorized domains in Firebase Console → Authentication → Settings
- For development, add `localhost:8000`

### Required Scopes for GitLab Token

When creating a GitLab Personal Access Token, ensure these scopes:
- `api` - Full API access
- `read_user` - Read user information
- `read_repository` - Read repository information

### Firestore Database Structure

The application will automatically create these collections:
- `users` - User profiles and GitLab info
- `sessions` - MR tracking sessions
- `mergeRequests` - Individual merge request data

## Security Best Practices

1. **Firestore Rules**
   - Never allow public read/write access
   - Always verify user authentication
   - Validate data before writes

2. **GitLab Tokens**
   - Use tokens with minimal required scopes
   - Regularly rotate access tokens
   - Never expose tokens in client-side code

3. **Firebase Configuration**
   - API keys are safe to expose (they identify your project)
   - Restrict access using Firestore rules, not by hiding config
   - Set up billing alerts to monitor usage

## Next Steps

1. **Create GitLab Access Token**
   - Go to GitLab → User Settings → Access Tokens
   - Create token with required scopes
   - Use in manual authentication flow

2. **Invite Team Members**
   - Share your deployed app URL
   - Help team members set up their GitLab tokens
   - Create your first tracking session

3. **Customize and Deploy**
   - Modify theme colors
   - Add your organization branding
   - Deploy to production

---

**Need Help?**

If you encounter issues:
1. Check the browser console for error messages
2. Verify all configuration steps
3. Review Firebase Console for usage and errors
4. Refer to the main README.md for troubleshooting