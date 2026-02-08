import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyBn3GUC_qrhidKCRVGSL24g4HNIKarDPeQ",
  authDomain: "chatbot-b810f.firebaseapp.com",
  projectId: "chatbot-b810f",
  storageBucket: "chatbot-b810f.firebasestorage.app",
  messagingSenderId: "178800524248",
  appId: "1:178800524248:web:c8710bc1b3f0d39b4750ad"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
