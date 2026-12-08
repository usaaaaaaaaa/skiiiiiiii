// Firebase Console → 프로젝트 설정 → 내 앱 → SDK 설정에서 값을 복사하세요.
// 이 브라우저 설정값은 공개돼도 괜찮습니다. 접근은 database.rules.json으로 제한됩니다.
export const firebaseConfig = {
  apiKey: "AIzaSyDr8ww-5xXkxOhunNe8bR3c1oeSdVUymnc",
  authDomain: "slopemate-35d42.firebaseapp.com",
  databaseURL: "https://slopemate-35d42-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "slopemate-35d42",
  appId: "1:855556358247:web:7bb03ef78bbfc9e98094c2"
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(value =>
  typeof value === "string" && value.length > 0 && !value.includes("YOUR_")
);
