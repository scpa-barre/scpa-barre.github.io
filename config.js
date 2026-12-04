/* MEN'S BARRE — 강좌 정보와 연결 설정
   강좌 정보는 여기만 고치면 신청 폼과 관리자 페이지에 같이 반영돼요.
   (정원·마감은 관리자 페이지를 한 번 열어야 서버 규칙에도 반영돼요. 구글 시트 사본 쪽 Code.gs의 CONFIG도 같이 맞춰 주세요.) */
window.MB = {
  info: {
    title: 'MEN’S BARRE',
    intro: '[강좌 소개 한두 문장 — 수업 방식, 대상, 효과]',
    badge: ['12.13', 'SUN'],                    // 동그란 스티커 두 줄 (날짜, 요일)
    period: '12.13 (일)',
    schedule: '11:00 – 11:50 · 50분',
    place: 'THE LAB',
    fee: '[금액]',                              // 비우면('') 화면에서 줄이 사라져요
    host: '[주최·담당 부서]',                    // 개인정보를 받는 곳(동의 안내에 표시)
    notice: '[연락 방법]으로 수업 전 안내드려요',  // 완료 화면 안내 문구
    retention: '강좌 종료 후 [기간] 이내 파기',   // 개인정보 보유 기간
    deadline: '',                               // 신청 마감. 예: '2026-12-12 18:00' (비우면 정원이 찰 때까지)
  },
  // capacity는 정원(숫자) — 꼭 실제 정원으로 바꿔 주세요
  classes: [
    { id: 'A', name: '원데이 클래스', when: '12.13 (일) 11:00–11:50', capacity: 10 },
  ],
  // Firebase 웹 앱 설정 (공개돼도 되는 값이에요. 누가 무엇을 읽고 쓸 수 있는지는 Firestore 보안 규칙이 정해요)
  firebase: { apiKey: 'AIzaSyA1TR9u4ALDuk564qipnwYQ0JRYDA5xjzA', authDomain: 'scpa-barre.firebaseapp.com', projectId: 'scpa-barre', appId: '1:803556046040:web:f8a24679cf8a33e065d3ad' },
  // 관리자 페이지 구글 로그인에 쓰는 웹 클라이언트 ID (공개돼도 되는 값)
  googleClientId: '803556046040-c51d1ho8rqp6laqvft66k0kmhon8f408.apps.googleusercontent.com',
  // 신청이 저장된 뒤 뒤에서 한 번 더 보내는 곳: 구글 시트 사본 + 신청 알림 메일
  mirror: 'https://script.google.com/macros/s/AKfycbyaIBPP3IMp_bdaQaPQZ3pesV5pjGcYjBkC1aihr2eZvBDQYO_768S2wajeTfj-1c4/exec',
};
