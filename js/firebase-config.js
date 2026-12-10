// ============================================================================
// 🔧 FIREBASE PROJECT CONFIG — manskit-23d9f
// ============================================================================
// See FIREBASE_SETUP.md (in the project root) for the full step-by-step guide
// if you ever need to recreate this or set it up on another project.
// ============================================================================

const firebaseConfig = {
    apiKey: "AIzaSyCtAv-26Sg-L4DQNd02_hBa47tvrny8pSU",
    authDomain: "manskit-23d9f.firebaseapp.com",
    projectId: "manskit-23d9f",
    storageBucket: "manskit-23d9f.firebasestorage.app",
    messagingSenderId: "504036502314",
    appId: "1:504036502314:web:d844d882593e1885a3cc53"
};

// Only initialize Firebase once the placeholder values above have actually been replaced.
if (typeof firebase !== 'undefined' && firebaseConfig.apiKey !== "YOUR_API_KEY") {
    firebase.initializeApp(firebaseConfig);
}
