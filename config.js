/* MEN'S BARRE — 강좌 기본 정보와 연결 설정
   · 장소·금액·안내 문구 같은 기본 정보는 여기(info)를 고치면 신청 폼과 관리자 페이지에 같이 반영돼요.
   · 수업(이름·날짜·시간·정원)은 관리자 페이지의 '수업 설정'에서 바꿔요. 아래 classes는 맨 처음 한 번만 쓰이는 값이에요. */
window.MB = {
  info: {
    title: 'MEN’S BARRE',
    intro: '',                                  // 제목 아래 소개 문장. 비우면('') 안 보여요
    badge: ['12.13', 'SUN'],                    // (예비) 수업에 날짜가 없을 때만 쓰는 값들
    period: '12.13 (일)',
    schedule: '11:00 – 11:50 · 50분',
    place: '서울 양천구 등촌로 32 태영프라자 5층\n“필라테스더랩”',   // \n = 줄바꿈. 한 줄은 중간에 끊기지 않게, 좁은 화면에서는 글자를 조금 줄여서 맞춰요
    fee: '20,000원',                              // 비우면('') 화면에서 줄이 사라져요
    instructor: '이건호',                         // 강사. 비우면('') 줄이 사라져요
    host: '서울 컨템포러리 필라테스 협회',                    // 개인정보를 받는 곳(동의 안내에 표시)
    notice: '[연락 방법]으로 수업 전 안내드려요',  // 완료 화면 안내 문구
    retention: '강좌 종료 후 환불 및 문의 대응을 목적으로 최대 3개월간 보관 후 폐기한다.',   // 개인정보 보유 기간
    // [필수] 운영에 관한 동의 — 펼쳤을 때 보이는 내용. ['항목', '내용'] 순서로 적어요 (전부 지우면 이 동의 칸이 사라져요)
    operation: [
      ['취소·환불', '[취소 및 환불 기준]'],
      ['지각·불참', '[지각 및 불참 시 처리 기준]'],
      ['안전 수칙', '[수업 중 안전 수칙 및 책임 범위]'],
      ['동의 거부', '동의를 거부할 권리가 있으며, 거부 시 수강 신청이 제한된다.'],
    ],
    deadline: '',                               // 신청 마감. 예: '2026-12-12 18:00' (비우면 정원이 찰 때까지)
  },
  // 맨 처음 값. 그 뒤로는 관리자 페이지의 '수업 설정'에서 바꾼 내용이 쓰여요
  classes: [
    { id: 'A', name: '원데이 클래스', date: '2026-12-13', start: '11:00', end: '11:50', capacity: 10 },
  ],
  // Firebase 웹 앱 설정 (공개돼도 되는 값이에요. 누가 무엇을 읽고 쓸 수 있는지는 Firestore 보안 규칙이 정해요)
  firebase: { apiKey: 'AIzaSyA1TR9u4ALDuk564qipnwYQ0JRYDA5xjzA', authDomain: 'scpa-barre.firebaseapp.com', projectId: 'scpa-barre', appId: '1:803556046040:web:f8a24679cf8a33e065d3ad' },
  // 관리자 페이지 구글 로그인에 쓰는 웹 클라이언트 ID (공개돼도 되는 값)
  googleClientId: '803556046040-c51d1ho8rqp6laqvft66k0kmhon8f408.apps.googleusercontent.com',
  // 신청이 저장된 뒤 뒤에서 한 번 더 보내는 곳: 구글 시트 사본 + 신청 알림 메일.
  // 지금은 꺼 둔 상태예요(알림 메일이 오지 않게). 다시 켜려면 아래 주소를 mirror 값으로 넣으면 돼요:
  //   https://script.google.com/macros/s/AKfycbyaIBPP3IMp_bdaQaPQZ3pesV5pjGcYjBkC1aihr2eZvBDQYO_768S2wajeTfj-1c4/exec
  mirror: '',
};
