# MEN'S BARRE 원데이 클래스 신청

- 신청 페이지: https://scpa-barre.github.io/
- 관리자 페이지: https://scpa-barre.github.io/admin/ (관리자 구글 계정으로 로그인해야 열려요)

## 파일

- `index.html` — 신청 페이지
- `config.js` — 강좌 정보(일정·장소·정원 등)와 연결 설정. 강좌 정보는 여기만 고치면 돼요
- `admin/` — 신청 현황을 보는 관리자 페이지
- `firebase/firestore.rules` — Firestore 보안 규칙 사본 (실제 규칙은 Firebase 콘솔에 있고, 관리자 이메일은 콘솔에만 적혀 있어요)
- `apps-script/` — 구글 시트 사본·알림 메일용 Apps Script 원본

## 동작

- 신청 내용은 Firebase(Firestore, 서울 리전)에 저장돼요. 신청자 정보는 관리자 계정으로만 읽을 수 있어요.
- 신청이 저장되면 같은 내용을 구글 시트에도 한 번 더 보내고(사본), 알림 메일이 나가요.
- 정원·마감을 `config.js`에서 바꿨다면 관리자 페이지를 한 번 열어 주세요. 그때 서버 규칙이 보는 값도 같이 바뀌어요.
  구글 시트 사본 쪽(`apps-script/Code.gs`의 `CONFIG`)도 같은 값으로 맞춰 주세요.
