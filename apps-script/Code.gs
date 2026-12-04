/**
 * MEN’S BARRE 원데이 클래스 신청 — 구글 Apps Script
 * 신청 내용은 이 스크립트가 연결된 구글 시트의 '신청' 탭에 한 줄씩 쌓여요.
 *
 * ▼▼▼ 강좌 정보는 여기(CONFIG)만 고치면 돼요 ▼▼▼
 */
const CONFIG = {
  title: 'MEN’S BARRE',
  intro: '[강좌 소개 한두 문장 — 수업 방식, 대상, 효과]',
  badge: ['12.13', 'SUN'],                   // 동그란 스티커에 들어가는 두 줄 (날짜, 요일)
  period: '12.13 (일)',
  schedule: '11:00 – 11:50 · 50분',
  place: 'THE LAB',                         // 주소를 덧붙여도 돼요. 예: 'THE LAB · [주소]'
  fee: '[금액]',                            // 비우면('') 화면에서 줄이 사라져요
  host: '[주최·담당 부서]',                  // 개인정보를 받는 곳(동의 안내에 표시)
  notice: '[연락 방법]으로 수업 전 안내드려요', // 완료 화면 안내 문구
  retention: '강좌 종료 후 [기간] 이내 파기',  // 개인정보 보유 기간
  deadline: '',                             // 신청 마감 일시. 예: '2026-12-12 18:00' (비우면 정원이 찰 때까지)
  notify: true,                             // 신청이 들어올 때마다 메일 알림 (끄려면 false)
  notifyEmail: '',                          // 알림 받을 메일. 비우면 이 스크립트를 만든 본인 메일로 와요. 여러 명은 쉼표로
  classes: [
    // 수업이 하나면 신청자가 고를 필요 없이 자동으로 선택돼요. capacity는 정원(숫자) — 꼭 실제 정원으로 바꿔 주세요
    { id: 'A', name: '원데이 클래스', when: '12.13 (일) 11:00–11:50', capacity: 10 },
  ],
};
/* ▲▲▲ 여기까지 ▲▲▲ */

const SHEET_NAME = '신청';
const HEADERS = ['신청일시', '신청번호', '이름', '연락처', '이메일', '반', '운동 경험', '주의할 부위', '건강정보 동의', '개인정보 동의'];
const COL = { phone: 3, cls: 5 }; // 0부터 센 열 번호

/**
 * 웹앱 주소로 들어오면 신청 페이지를 보여 줘요. ?action=status 는 다른 곳에 올린 페이지용.
 * 주소 뒤에 ?page=admin 을 붙이면 관리자 페이지 — '나만' 볼 수 있게 따로 배포한 주소에서, 본인 구글 계정으로만 열려요.
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'status') return json_(getStatus());
  if (p.page === 'admin') {
    return HtmlService.createHtmlOutputFromFile('admin')   // 내용은 getAdminData()가 본인 확인 뒤에만 내려줘요
      .setTitle(CONFIG.title + ' 신청 현황 (관리자)')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle(CONFIG.title + ' 원데이 클래스 신청')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 다른 곳(GitHub Pages 등)에 올린 페이지에서 보내는 신청 */
function doPost(e) {
  let data = {};
  try { data = JSON.parse(e.postData.contents); } catch (err) { /* 잘못된 요청 */ }
  return json_(submit(data));
}

/** 강좌 정보와 반별 잔여석 */
function getStatus() {
  const rows = rows_(sheet_());
  const counts = {};
  rows.forEach(r => { const c = String(r[COL.cls]); counts[c] = (counts[c] || 0) + 1; });
  return {
    config: {
      title: CONFIG.title, intro: CONFIG.intro, period: CONFIG.period, schedule: CONFIG.schedule,
      place: CONFIG.place, fee: CONFIG.fee, host: CONFIG.host, notice: CONFIG.notice,
      retention: CONFIG.retention, deadline: CONFIG.deadline, badge: CONFIG.badge,
    },
    classes: CONFIG.classes.map(c => ({
      id: c.id, name: c.name, when: c.when, capacity: c.capacity,
      left: Math.max(0, c.capacity - (counts[c.name] || 0)),
    })),
    closed: isClosed_(),
  };
}

/** 관리자 페이지용 신청자 목록. 이 스크립트 주인이 로그인한 상태가 아니면 아무것도 주지 않아요 */
function getAdminData() {
  if (!isAdmin_()) return { ok: false, code: 'denied' };
  const rows = rows_(sheet_());
  const counts = {};
  rows.forEach(r => { const c = String(r[COL.cls]); counts[c] = (counts[c] || 0) + 1; });
  const fmt = (d, f) => d instanceof Date ? Utilities.formatDate(d, 'Asia/Seoul', f) : String(d || '');
  return {
    ok: true,
    config: { title: CONFIG.title, period: CONFIG.period, schedule: CONFIG.schedule, place: CONFIG.place, badge: CONFIG.badge },
    classes: CONFIG.classes.map(c => ({ id: c.id, name: c.name, when: c.when, capacity: c.capacity, count: counts[c.name] || 0 })),
    rows: rows.map(r => ({
      at: fmt(r[0], 'MM.dd HH:mm'), no: String(r[1]), name: String(r[2]).replace(/^'/, ''), phone: String(r[3]),
      email: String(r[4]), cls: String(r[5]), level: String(r[6]), note: String(r[7]).replace(/^'/, ''),
    })).reverse(),                                            // 최근 신청이 위로
    sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    updated: Utilities.formatDate(new Date(), 'Asia/Seoul', 'HH:mm'),
  };
}

/** 지금 접속한 사람이 이 스크립트의 주인(배포한 본인)인지. 공개 주소로 들어온 방문자는 계정이 확인되지 않아 항상 false */
function isAdmin_() {
  try {
    const owner = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
    const who = String(Session.getActiveUser().getEmail() || '').toLowerCase();
    return !!who && who === owner;
  } catch (err) {
    return false;
  }
}

/** 신청 저장: 정원·중복·마감을 잠금 안에서 다시 확인해요 */
function submit(d) {
  d = d || {};
  if (d.website) return { ok: true, no: '-' };               // 자동 등록 봇 걸러내기(숨은 칸)
  if (isClosed_()) return fail_('closed', '모집 기간이 끝났어요.');

  const name = clean_(d.name, 30);
  const phone = String(d.phone || '').replace(/\D/g, '');
  const email = clean_(d.email, 80);
  const level = clean_(d.level, 20);
  const note = clean_(d.note, 300);
  const cls = CONFIG.classes.find(c => c.id === d.classId);

  if (name.length < 2 || !/^01\d{8,9}$/.test(phone) || !cls || d.agree !== true) {
    return fail_('invalid', '입력 내용을 다시 확인해 주세요.');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail_('invalid', '이메일 형식을 확인해 주세요.');
  if (note && d.healthAgree !== true) return fail_('invalid', '주의할 부위를 적으셨다면 건강 정보 동의가 필요해요.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return fail_('busy', '신청이 몰리고 있어요. 잠시 후 다시 눌러 주세요.');
  let done = null;
  try {
    const sh = sheet_();
    const rows = rows_(sh);
    if (rows.some(r => String(r[COL.phone]).replace(/\D/g, '') === phone)) {
      return fail_('dup', '이 연락처로 이미 신청하셨어요.');
    }
    const taken = rows.filter(r => String(r[COL.cls]) === cls.name).length;
    if (taken >= cls.capacity) {
      const res = fail_('full', cls.name + '이 방금 마감됐어요. 다른 반을 골라 주세요.');
      res.status = getStatus();
      return res;
    }
    const no = 'BR-' + String(rows.length + 1).padStart(4, '0');
    const prettyPhone = phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
    sh.appendRow([new Date(), no, name, prettyPhone, email, cls.name, level, note,
                  note && d.healthAgree === true ? '동의' : '', '동의']);
    done = { no: no, name: name.replace(/^'/, ''), phone: prettyPhone, email: email, cls: cls, level: level,
             hasNote: !!note, left: cls.capacity - taken - 1 };
  } finally {
    lock.releaseLock();
  }
  notify_(done); // 알림 메일이 실패해도 신청은 이미 저장돼 있어요
  return { ok: true, no: done.no, name: done.name, className: cls.name, when: cls.when };
}

/** 편집기에서 이 함수를 골라 ▶실행하면 알림 메일 권한을 승인하고 시험 메일을 받아 볼 수 있어요 */
function testNotify() {
  const c = CONFIG.classes[0];
  notify_({ no: 'BR-TEST', name: '테스트', phone: '010-0000-0000', email: '', cls: c, level: '처음이에요', hasNote: false, left: c.capacity });
}

/* ---------- 내부 도우미 ---------- */
function notify_(a) {
  if (!CONFIG.notify || !a) return;
  try {
    const to = CONFIG.notifyEmail || Session.getEffectiveUser().getEmail();
    if (!to) return;
    const full = a.left <= 0;
    const subject = (full ? '[마감] ' + a.cls.name + ' 정원이 찼어요 — ' : '[신청] ') +
                    a.name + ' · ' + a.cls.name + (full ? '' : ' (남은 자리 ' + a.left + '석)');
    const body = [
      '새 수강 신청이 들어왔어요.', '',
      '신청번호   ' + a.no,
      '이름       ' + a.name,
      '연락처     ' + a.phone,
      a.email ? '이메일     ' + a.email : null,
      '반         ' + a.cls.name + ' · ' + a.cls.when,
      '운동 경험  ' + (a.level || '-'),
      '주의할 부위 ' + (a.hasNote ? '있음 (시트에서 확인해 주세요)' : '없음'),
      '신청일시   ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), '',
      a.cls.name + ' 남은 자리: ' + Math.max(0, a.left) + '석 / 정원 ' + a.cls.capacity + '명',
      '신청 시트: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    ].filter(x => x !== null).join('\n');
    MailApp.sendEmail({ to: to, subject: subject, body: body, name: CONFIG.title + ' 신청 알림' });
  } catch (err) {
    console.warn('알림 메일 실패: ' + err);
  }
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sh.getRange('D:D').setNumberFormat('@'); // 연락처 앞자리 0 지키기
  }
  return sh;
}

function rows_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
}

function isClosed_() {
  const m = String(CONFIG.deadline || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return false;
  const h = m[4] ? Number(m[4]) : 23, mi = m[5] ? Number(m[5]) : 59;
  const deadlineUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h - 9, mi); // 한국 시간 기준
  return Date.now() > deadlineUtc;
}

function clean_(v, max) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u001F]/g, ' ').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // 시트 수식으로 읽히지 않게
  return s;
}

function fail_(code, message) { return { ok: false, code: code, message: message }; }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
