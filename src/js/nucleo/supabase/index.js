// Todo lo que la aplicación necesita de Supabase se importa desde aquí.
export { supabase } from "./cliente.js";
export { getDoc, getDocs } from "./lecturas.js";
export { addDoc, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction } from "./escrituras.js";
export { getPeople, getPerson, listClassmates, listPeople, peopleBornOn, searchPeople } from "./personas.js";
export { onSnapshot } from "./tiempo-real.js";
export { auth, isAdmin, onAuthStateChanged } from "./sesion.js";
export { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from "./cuentas.js";
export { db, collection, doc, where, orderBy, limit, query, refreshEvery } from "./referencias.js";
export { getLoginWait } from "./limite-acceso.js";
export { Timestamp, serverTimestamp, increment, arrayUnion, arrayRemove, deleteField } from "./valores.js";
