// ============================================================================
// 🔧 FIREBASE PROJECT CONFIG — moneycount-47e12
// ============================================================================
// See FIREBASE_SETUP.md (in the project root) for the full step-by-step guide
// if you ever need to recreate this or set it up on another project.
// ============================================================================

const firebaseConfig = {
    apiKey: "AIzaSyDDnlPBXlj-UwutBKcbb2uI_FTG4c3-IH8",
    authDomain: "moneycount-47e12.firebaseapp.com",
    projectId: "moneycount-47e12",
    storageBucket: "moneycount-47e12.firebasestorage.app",
    messagingSenderId: "1091213653642",
    appId: "1:1091213653642:web:a076c60abe091e92eb5f73"
};

// Only initialize Firebase once the placeholder values above have actually been replaced.
if (typeof firebase !== 'undefined' && firebaseConfig.apiKey !== "YOUR_API_KEY") {
    firebase.initializeApp(firebaseConfig);
}
