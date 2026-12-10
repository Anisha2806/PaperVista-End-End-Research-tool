import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyDutXS7yoL6vGSGYfwbqFW4VqXLYSxarsA",
  authDomain: "fyp-papervista.firebaseapp.com",
  projectId: "fyp-papervista",
  storageBucket: "fyp-papervista.appspot.com",
  messagingSenderId: "278303440676",
  appId: "1:278303440676:web:2125d08629595805503db1",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export default app;
