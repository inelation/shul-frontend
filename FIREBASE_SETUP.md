# Firebase Auth Setup - Fix "Domain Not Allowed" Error

## Problem
When testing locally, you get "Domain not allowed" error because Firebase Auth doesn't recognize localhost.

## Solution: Add Authorized Domains

1. **Go to Firebase Console:**
   - Visit: https://console.firebase.google.com/
   - Select project: `aliyah-action`

2. **Navigate to Authentication Settings:**
   - Click **Authentication** in left sidebar
   - Click **Settings** tab
   - Scroll to **Authorized domains**

3. **Add Local Development Domains:**
   Click **Add domain** and add these:
   - `localhost`
   - `127.0.0.1`
   - `192.168.1.194` (your local IP - check what yours is)
   - Any other local IPs you use

4. **Save Changes**

## Alternative: Use Firebase Emulators (Recommended for Development)

If you want to test without internet/auth, use Firebase Emulators:

1. **Install Firebase Emulators:**
   ```bash
   npm install -g firebase-tools
   firebase init emulators
   # Select: Authentication, Firestore, Functions
   ```

2. **Start Emulators:**
   ```bash
   firebase emulators:start
   ```

3. **The frontend already connects to emulators automatically** when on localhost!

## Quick Fix for Now

The easiest solution is to add `localhost` and `127.0.0.1` to authorized domains in Firebase Console. This takes 2 minutes and you'll be able to test immediately.

## Check Your Current Authorized Domains

In Firebase Console → Authentication → Settings → Authorized domains, you should see:
- `aliyah-action.firebaseapp.com` (auto-added)
- `aliyah-action.web.app` (auto-added)
- `localhost` ← **Add this**
- `127.0.0.1` ← **Add this**









