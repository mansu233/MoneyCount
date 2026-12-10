# Setting up Cloud Backup (Firebase) for MANSKIT

This app is fully offline by default — all your data lives only in your browser. Cloud
Backup is an **optional** add-on that lets you back up your data to your own free Firebase
project and restore it on another device by logging in with the same email/password.

The app code is already wired up for this. You just need to create your own free Firebase
project (a few minutes, no credit card required) and paste in some values. Nobody else can
set this up for you — it's tied to your own Google account.

---

## Part A — Create your Firebase project

1. Go to **https://console.firebase.google.com/** and sign in with any Google account.
2. Click **"Add project"**.
3. Give it a name, e.g. `manskit-app` → **Continue**.
4. When asked about Google Analytics, you can turn it **off** (not needed) → **Create project**.
5. Wait for it to finish, then click **Continue** to enter the project.

## Part B — Register a Web App (to get your config keys)

1. On the project's home screen, click the **`</>`** (Web) icon to add a web app.
2. Give it a nickname, e.g. `MoneyCount Web`.
3. **Do not** check "Also set up Firebase Hosting" — you don't need it.
4. Click **Register app**.
5. You'll see a code block that looks like this:
   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "manskit-app.firebaseapp.com",
     projectId: "manskit-app",
     storageBucket: "manskit-app.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abcdef123456"
   };
   ```
   **Copy this whole block** — you'll need it in Part E. Click **Continue to console**.

## Part C — Turn on Email/Password sign-in

1. In the left sidebar, go to **Build → Authentication**.
2. Click **Get started**.
3. Click **Email/Password** in the provider list.
4. Toggle it **Enabled** → **Save**.

## Part D — Turn on Firestore Database

1. In the left sidebar, go to **Build → Firestore Database**.
2. Click **Create database**.
3. Choose **Start in production mode** → **Next**.
4. Pick a location close to you (e.g. `asia-south1` for India) → **Enable**.
5. Once it's created, click the **Rules** tab and replace the contents with:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /backups/{userId} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```
6. Click **Publish**.

   This rule makes sure each person can only ever read or write their *own* backup —
   nobody, including you from a different account, can see anyone else's data.

## Part E — Plug your config into the app

1. Open the file **`js/firebase-config.js`** in this project.
2. Replace the placeholder object with the real values you copied in Part B:
   ```js
   const firebaseConfig = {
       apiKey: "AIza...",
       authDomain: "manskit-app.firebaseapp.com",
       projectId: "manskit-app",
       storageBucket: "manskit-app.appspot.com",
       messagingSenderId: "123456789",
       appId: "1:123456789:web:abcdef123456"
   };
   ```
3. Save the file and re-upload/redeploy your app files (or just refresh if you're testing
   locally with your own web server — see note below about `file://` not working).

## Part F — Use it

1. Open the app → **Menu & Tools → 💾 Backup & Sync**.
2. Under **☁️ Cloud Backup (Firebase)**, enter an email + password and tap **Create Account**.
3. Tap **☁️ Backup Now to Cloud** any time you want to save your current data.
4. On a new device (or after clearing your browser), open the app, tap **Log In** with the
   same email/password, then **⬇️ Restore from Cloud**.

---

## Important notes

- **This needs an internet connection.** Firebase is a cloud service — Cloud Backup won't
  work offline (the rest of the app still will, as always).
- **`file://` won't work.** Firebase Auth requires the app to be served over `http://` or
  `https://` (e.g. via GitHub Pages, Netlify, Vercel, or any real web host) — opening
  `index.html` directly by double-clicking it will not let Cloud Backup connect.
- **This is untested against a live Firebase project** on my end — I don't have the ability
  to create a Google account or a live project in this environment, so the code is written
  carefully against Firebase's documented API but you'll be the first to actually run it.
  If something doesn't behave as expected, the browser's developer console (F12 → Console
  tab) will show the exact error Firebase reports, which is usually very descriptive.
- **Free tier is plenty.** Firebase's free "Spark" plan includes far more Firestore reads/
  writes per day than a personal finance app like this will ever use.
- If you'd rather not set this up at all, that's completely fine — just leave
  `js/firebase-config.js` as-is and the Cloud Backup section will show a small note instead
  of buttons, and the rest of the app is unaffected.
