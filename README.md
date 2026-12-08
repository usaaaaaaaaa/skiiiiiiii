# 슬로프메이트 · GitHub Pages용 하이원 친구 앱

하이원 스키장에서 친구와 초대 코드로 연결하고, 본인이 켠 동안만 현재 위치를 실시간으로 나누는 모바일 웹 앱입니다. 코스 안내는 하이원 공개 제원을 코스 번호를 눌러 표로 보는 방식입니다.

## 1. Firebase 실시간 연결 설정

GitHub Pages는 정적 파일을 올리는 서비스라 Node 서버를 실행하지 않습니다. 친구끼리 휴대폰을 달리해도 같은 실시간 데이터를 보도록 Firebase Realtime Database와 익명 로그인을 사용합니다.

1. Firebase Console에서 프로젝트를 만들고 웹 앱을 추가합니다.
2. Authentication에서 **익명(Anonymous) 로그인** 제공자를 켭니다.
3. Realtime Database를 만들고 데이터베이스 URL을 확인합니다. 데이터베이스 위치는 친구들이 주로 접속할 지역에 가까운 곳을 고릅니다.
4. `database.rules.json`의 내용을 Realtime Database의 Rules에 붙여 넣고 게시합니다. **테스트 모드의 공개 읽기/쓰기는 사용하지 마세요.**
5. Firebase 웹 앱 설정값 `apiKey`, `authDomain`, `databaseURL`, `projectId`, `appId`를 `public/firebase-config.js`의 `YOUR_...` 값과 바꿉니다.
6. Authentication의 승인된 도메인에 `<깃허브아이디>.github.io`를 추가합니다.

Firebase 웹 설정값은 브라우저에 공개되는 설정입니다. 실제 접근 제한은 데이터베이스 보안 규칙이 담당합니다. 초대 코드를 아는 익명 계정만 해당 모임에 들어올 수 있고, 계정은 자기 프로필과 자기 위치만 쓸 수 있습니다. Firebase 서비스 계정 키나 비밀번호는 웹앱에 넣지 마세요.

## 2. GitHub Pages 게시

1. 이 폴더의 파일 전체를 GitHub 저장소에 올리고 기본 브랜치를 `main`으로 둡니다.
2. 저장소의 **Settings → Pages → Build and deployment → Source**에서 **GitHub Actions**를 선택합니다.
3. `main`에 푸시하면 `.github/workflows/pages.yml`이 `public/`을 게시합니다. 저장소의 **Actions**에서 배포가 끝나면 GitHub가 사이트 주소를 보여줍니다.
4. 그 주소를 두 휴대폰에서 열면 같은 사이트와 Firebase 모임을 쓸 수 있습니다. 초대 링크를 열고 각자 닉네임과 8자리 코드로 참여합니다.

## 위치 공유

- 위치는 사용자가 **위치 공유 시작**을 누르고 동의한 뒤에만 전송합니다.
- 위치 좌표는 프로필과 다른 경로에 저장합니다. 모임에 참여한 동안, 공유 시간이 남은 좌표만 읽을 수 있도록 데이터베이스 규칙이 제한합니다. 공유를 끄거나 모임에서 나가면 위치 레코드를 지우고, 최대 2시간 후 자동 종료합니다.
- 공유 위치는 35초 이상 갱신되지 않으면 지도에서 숨깁니다. 브라우저 웹앱은 닫혀 있거나 휴대폰이 절전 상태일 때 백그라운드 GPS가 계속 보장되지는 않습니다.
- 초대 코드는 알고 있는 친구에게만 보내고 공개 게시물에는 올리지 마세요. 코드를 받은 모임 친구는 위치 공유를 켠 사람의 위치를 볼 수 있습니다.
- Firebase 계정과 GitHub Pages 도메인 연결이 끝나기 전에는 다른 휴대폰 간 공유가 작동하지 않습니다.

Firebase 설정 전에는 **미리보기 모임 코드**를 만들 수 있습니다. 이 코드는 현재 기기의 화면과 흐름을 확인하는 용도라서 다른 휴대폰에서 참여할 수 없습니다. 실제 친구 연결은 Firebase 설정을 채우고 GitHub Pages 주소를 두 휴대폰에서 열었을 때 사용합니다.

## 휴대폰에서 앱처럼 열기

GitHub Pages 주소는 HTTPS로 열립니다. iPhone은 Safari의 **공유 → 홈 화면에 추가**, Android는 Chrome 메뉴의 **앱 설치** 또는 **홈 화면에 추가**를 누르면 홈 화면에서 실행할 수 있습니다. 위치 기능을 쓸 때는 브라우저의 위치 권한을 허용해야 합니다.

## 로컬 미리보기

Firebase 설정을 채운 뒤 `start.bat`을 실행하고 `http://localhost:3000`에서 미리 봅니다. localhost는 자기 컴퓨터에서만 열리는 주소이므로 친구 휴대폰 배포 주소로 쓰지 마세요.

날씨는 하이원 주변의 Open-Meteo 예보입니다. 슬로프 제원과 운영 공지는 [하이원 공식 슬로프 안내](https://www.high1.com/ski/slopeView.do?key=748&mode=p)에서 확인할 수 있습니다. 히어로 사진은 Unsplash의 Mauro Leon 작품이며 원본 및 라이선스를 페이지에 표시합니다.
