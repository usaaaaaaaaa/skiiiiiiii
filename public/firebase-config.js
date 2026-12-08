// Firebase Console → 프로젝트 설정 → 내 앱 → SDK 설정에서 값을 복사하세요.
// 이 브라우저 설정값은 공개돼도 괜찮습니다. 접근은 database.rules.json으로 제한됩니다.
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL: "https://YOUR_DATABASE_NAME.REGION.firebasedatabase.app",
  projectId: "YOUR_PROJECT_ID",
  appId: "YOUR_APP_ID"
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(value =>
  typeof value === "string" && value.length > 0 && !value.includes("YOUR_")
);
