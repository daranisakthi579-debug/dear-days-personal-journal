
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: "AIzaSyBbHtO7asJOm-kXZZhtwkUgwt5pU2Iud28",
  authDomain: 'dear-days-journal.firebaseapp.com',
  projectId: 'dear-days-journal',
  storageBucket: 'dear-days-journal.firebasestorage.app',
  messagingSenderId: '310378588729',
  appId: '1:310378588729:web:63f13565d19c315890bbe8'
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)
