import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  createUserWithEmailAndPassword,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot,
  collection,
  query,
  getDocs,
} from 'firebase/firestore';

const myFirebaseConfig = {
  apiKey: 'AIzaSyDgp7rt37Ird69lNPjgVTef80004-caZjg',
  authDomain: 'fatura-familia-ac61e.firebaseapp.com',
  projectId: 'fatura-familia-ac61e',
  storageBucket: 'fatura-familia-ac61e.firebasestorage.app',
  messagingSenderId: '300604161734',
  appId: '1:300604161734:web:d44b899f96c6428868e1c7',
};

declare global {
  interface Window {
    __app_id?: string;
  }
}

export const ENV_APP_ID =
  typeof window !== 'undefined' && typeof window.__app_id !== 'undefined'
    ? window.__app_id
    : 'fatura-familia';

export const app = initializeApp(myFirebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const getGroupsCollectionRef = () =>
  collection(db, 'artifacts', ENV_APP_ID, 'public', 'data', 'groups');

export const getGroupDocRef = (groupId: string) =>
  doc(db, 'artifacts', ENV_APP_ID, 'public', 'data', 'groups', groupId);

export {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  createUserWithEmailAndPassword,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot,
  query,
  getDocs,
};
