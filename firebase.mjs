import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore,
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
export function connect(config) {
  const app = initializeApp(config),
    auth = getAuth(app),
    db = getFirestore(app),
    profile = (uid) => doc(db, "profiles", uid),
    ledger = (uid) => doc(db, "ledgers", uid);
  return {
    admin: false,
    login: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),
    watchAuth: (fn) => onAuthStateChanged(auth, fn),
    isAdmin: async (uid) => (await getDoc(doc(db, "admins", uid))).exists(),
    ensureProfile: async (u) => {
      let p = profile(u.uid);
      await runTransaction(db, async (tx) => {
        let snap = await tx.get(p);
        if (!snap.exists())
          tx.set(p, {
            name: u.displayName || "",
            email: u.email || "",
            status: "pending",
            createdAt: serverTimestamp(),
          });
      });
    },
    watchProfile: (uid, fn, err) =>
      onSnapshot(profile(uid), (s) => fn(s.data()), err),
    watchData: (uid, fn, err) =>
      onSnapshot(
        ledger(uid),
        { includeMetadataChanges: true },
        (s) => {
          if (!s.metadata.hasPendingWrites && !s.metadata.fromCache)
            fn(s.data());
        },
        err,
      ),
    write: async (uid, rev, state) =>
      runTransaction(db, async (tx) => {
        let r = ledger(uid),
          snap = await tx.get(r),
          current = snap.data()?.rev || 0;
        if (current !== rev)
          throw Error(
            "別の端末で更新されました。再読み込みしてから操作してください。",
          );
        if (new TextEncoder().encode(JSON.stringify(state)).length > 700000)
          throw Error(
            "保存容量の上限に近づきました。JSONをバックアップしてください。",
          );
        tx.set(r, { rev: rev + 1, state, updatedAt: serverTimestamp() });
        return rev + 1;
      }),
    listProfiles: async () => {
      let r = await getDocs(collection(db, "profiles"));
      return r.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    approve: (uid, status) =>
      updateDoc(profile(uid), { status, reviewedAt: serverTimestamp() }),
  };
}
