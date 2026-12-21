// MEN’S BARRE 전용 독립 프로젝트. 웹 앱으로 공개하지 않습니다.
// 알림 주제와 선택 사항인 발행 토큰은 이 프로젝트의 스크립트 속성에만 둡니다.
const BARRE = Object.freeze({
  project: 'scpa-barre',
  from: 1797847133144, // config.js의 notifyFrom과 동일하게 유지
  batch: 12, retryMinutes: [1, 5, 15],
  cursor: 'BARRE_LAST_SEQ', receipt: 'BARRE_UNSAVED_RECEIPT'
});

function installBarreNotifications() {
  const settings = barreSettings_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('다른 작업이 진행 중입니다. 잠시 뒤 다시 실행해 주세요.');
  try {
    // 설치할 때 기존 접수 내역을 재발행하지 않습니다. 대기 기준 시각부터만 처리합니다.
    const status = barreDb_('/public/status?mask.fieldPaths=seq');
    const seq = Number(status.fields && status.fields.seq && status.fields.seq.integerValue);
    if (!Number.isSafeInteger(seq) || seq < 0) throw new Error('접수번호를 확인할 수 없습니다.');
    if (settings.props.getProperty(BARRE.cursor) === null) {
      const first = barreQuery_('createdAt', 'GREATER_THAN_OR_EQUAL', {timestampValue: new Date(BARRE.from).toISOString()}, 1);
      const firstSeq = first.length ? barreSeq_(first[0]) : seq + 1;
      settings.props.setProperty(BARRE.cursor, String(Math.max(0, Math.min(seq, firstSeq - 1))));
    }
    // 관리자 전용 문서에서 쓰기 권한도 확인합니다. 신청 정보는 건드리지 않습니다.
    barreDb_('/admin/ntfySetup?updateMask.fieldPaths=installedAt&mask.fieldPaths=installedAt',
      {fields:{installedAt:{timestampValue:new Date().toISOString()}}}, 'patch');
    if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sendBarreNotifications')) {
      ScriptApp.newTrigger('sendBarreNotifications').timeBased().everyMinutes(1).create();
    }
    console.log('알림 발송 작업이 등록됐습니다. 기존 신청에는 시험 발송하지 않습니다.');
  } finally { lock.releaseLock(); }
}

function sendBarreNotifications() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const settings = barreSettings_(), props = settings.props;
    const cursor = props.getProperty(BARRE.cursor);
    if (!cursor || !/^\d+$/.test(cursor)) throw new Error('먼저 installBarreNotifications를 실행해 주세요.');
    // 발행 직후 기록 저장만 실패한 경우 발행을 반복하지 않고 기록부터 복구합니다.
    const receipt = props.getProperty(BARRE.receipt);
    if (receipt) barreRestore_(props, JSON.parse(receipt));

    const deadline = Date.now() + 170000;
    // 접수번호는 신청 문서와 같은 커밋에서 1씩 증가합니다. 삭제로 생긴 결번은 건너뜁니다.
    const fresh = barreQuery_('seq', 'GREATER_THAN', {integerValue:cursor}, BARRE.batch);
    for (const doc of fresh) {
      const seq = barreSeq_(doc);
      if (Date.now() > deadline) break;
      if (!doc.fields.ntfyDelivery) barreHandle_(settings, doc, false);
      // 발송 결과 또는 다음 재시각이 저장된 뒤에만 진행합니다.
      props.setProperty(BARRE.cursor, String(seq));
    }
    if (Date.now() > deadline) return;
    const due = barreQuery_('ntfyDelivery.nextAt','LESS_THAN_OR_EQUAL',{timestampValue:new Date().toISOString()}, BARRE.batch);
    for (const doc of due) {
      if (Date.now() > deadline) break;
      barreHandle_(settings, doc, true);
    }
  } finally { lock.releaseLock(); }
}

function barreSettings_() {
  const props = PropertiesService.getScriptProperties();
  const topic = String(props.getProperty('NTFY_TOPIC') || '').trim();
  const token = String(props.getProperty('NTFY_TOKEN') || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(topic)) throw new Error('스크립트 속성 NTFY_TOPIC에 예약된 주제 이름을 설정하세요.');
  return {props, topic, token};
}

function barreDb_(suffix, body, method) {
  const url = 'https://firestore.googleapis.com/v1/projects/' + BARRE.project + '/databases/(default)/documents' + suffix;
  const options = {
    method:method || (body ? 'post' : 'get'), muteHttpExceptions:true, followRedirects:false,
    headers:{Authorization:'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project':BARRE.project}
  };
  if (body) { options.contentType='application/json'; options.payload=JSON.stringify(body); }
  // 예외에 연락처가 포함된 문서 경로나 요청 본문이 남지 않도록 합니다.
  let response;
  try { response = UrlFetchApp.fetch(url, options); }
  catch (_) { throw new Error('Firestore 통신 오류'); }
  const code = response.getResponseCode();
  if (code !== 200) throw new Error('Firestore 요청 실패 (HTTP ' + code + ')');
  try { return JSON.parse(response.getContentText()); }
  catch (_) { throw new Error('Firestore 응답 형식을 확인할 수 없습니다.'); }
}

function barreQuery_(path, op, value, limit) {
  const field = {fieldPath:path};
  const query = {
    from:[{collectionId:'applications'}],
    select:{fields:['seq','createdAt','ntfyDelivery'].map(fieldPath => ({fieldPath}))},
    where:{fieldFilter:{field,op,value}}, limit
  };
  if (op !== 'EQUAL') query.orderBy = [{field,direction:'ASCENDING'}];
  const rows = barreDb_(':runQuery', {structuredQuery:query});
  if (!Array.isArray(rows) || rows.some(r => r.error)) throw new Error('신청 조회 실패');
  return rows.filter(r => r.document).map(r => r.document);
}

function barreSeq_(doc) {
  const seq = Number(doc.fields.seq && doc.fields.seq.integerValue);
  if (!Number.isSafeInteger(seq) || seq < 1) throw new Error('유효하지 않은 접수번호입니다.');
  return seq;
}

// 신청 전체를 덮어쓰지 않습니다. 문서가 변경되거나 취소됐다면 저장하지 않습니다.
function barreWrite_(doc, fields, claim) {
  const prefix = 'projects/' + BARRE.project + '/databases/(default)/documents/applications/';
  if (!doc.name.startsWith(prefix) || !doc.updateTime) throw new Error('신청 문서 경로 또는 버전 오류');
  const id = doc.name.slice(prefix.length);
  if (!id || id.includes('/')) throw new Error('신청 문서 경로 오류');
  const read = claim ? '&mask.fieldPaths=name&mask.fieldPaths=className' : '&mask.fieldPaths=seq';
  return barreDb_('/applications/' + encodeURIComponent(id) + '?updateMask.fieldPaths=ntfyDelivery' +
    '&currentDocument.updateTime=' + encodeURIComponent(doc.updateTime) + read,
    {fields:{ntfyDelivery:{mapValue:{fields}}}}, 'patch');
}

function barreRestore_(props, receipt) {
  const docs = barreQuery_('seq','EQUAL',{integerValue:String(receipt.seq)}, 1);
  if (docs.length) {
    const doc = docs[0], old = doc.fields.ntfyDelivery;
    const fields = old && old.mapValue.fields;
    if (fields && fields.state.stringValue === 'sending' &&
        fields.attemptId.stringValue === receipt.fields.attemptId.stringValue) {
      barreWrite_(doc, receipt.fields, false);
    }
  }
  // 신청이 이미 취소됐거나 발행 결과가 저장되어 있으면 끝냅니다.
  props.deleteProperty(BARRE.receipt);
}

function barreHandle_(settings, doc, retry) {
  const created = Date.parse((doc.fields.createdAt || {}).timestampValue);
  if (!Number.isFinite(created) || created < BARRE.from) return;
  const seq = barreSeq_(doc), now = Date.now();
  const old = doc.fields.ntfyDelivery && doc.fields.ntfyDelivery.mapValue.fields;
  if (retry) {
    if (!old || !old.nextAt || Date.parse(old.nextAt.timestampValue) > now) return;
    if (old.state.stringValue === 'sending') {
      // 발행 도중 실행이 강제 종료되면 발행 여부가 불명확합니다. 무조건 다시 보내지 않습니다.
      const unknown = Object.assign({}, old, {state:{stringValue:'unknown'}, at:{timestampValue:new Date(now).toISOString()}});
      delete unknown.nextAt;
      barreWrite_(doc, unknown, false);
      return;
    }
    if (old.state.stringValue !== 'retry') return;
  } else if (old) return;
  const attempt = old ? Number(old.attempts.integerValue) + 1 : 1;
  const fields = {
    state:{stringValue:'sending'}, attempts:{integerValue:String(attempt)},
    attemptId:{stringValue:Utilities.getUuid()}, at:{timestampValue:new Date(now).toISOString()},
    nextAt:{timestampValue:new Date(now+8*60000).toISOString()}
  };
  // 먼저 조건부 갱신으로 이 신청을 맡습니다. 이 시점에 한해 이름과 수업명만 받습니다.
  const claimed = barreWrite_(doc, fields, true);
  const result = barrePublish_(settings, claimed.fields);
  const done = Date.now();
  fields.at = {timestampValue:new Date(done).toISOString()};
  delete fields.nextAt;
  if (result.code) fields.httpStatus = {integerValue:String(result.code)};
  if (result.id) {
    fields.state = {stringValue:'accepted'};
    fields.messageId = {stringValue:result.id};
  } else if (result.transient && attempt <= BARRE.retryMinutes.length) {
    fields.state = {stringValue:'retry'};
    const minutes = Math.max(BARRE.retryMinutes[attempt-1],result.waitMinutes || 0);
    fields.nextAt = {timestampValue:new Date(done + minutes*60000).toISOString()};
  } else {
    fields.state = {stringValue:result.unknown ? 'unknown' : 'failed'};
  }
  // 응답 저장 중 관리자 수정과 충돌해도 발행을 반복하지 않습니다. 영수증에는 개인정보가 없습니다.
  settings.props.setProperty(BARRE.receipt, JSON.stringify({seq,fields}));
  barreWrite_(claimed, fields, false);
  settings.props.deleteProperty(BARRE.receipt);
}

function barrePublish_(settings, data) {
  const name = String((data.name || {}).stringValue || '').trim();
  const cls = String((data.className || {}).stringValue || '').trim();
  if (!name || !cls) return {code:0};
  const payload = {
    topic:settings.topic, title:'MEN’S BARRE',
    message:name + ' 님이 ' + cls + barreJosa_(cls) + ' 신청하셨습니다.',
    click:'https://scpa-barre.github.io/admin/'
  };
  const options = {method:'post', contentType:'application/json; charset=utf-8',
    payload:JSON.stringify(payload), followRedirects:false, muteHttpExceptions:true, timeoutSeconds:20};
  if (settings.token) options.headers = {Authorization:'Bearer ' + settings.token};
  let response;
  try { response = UrlFetchApp.fetch('https://ntfy.sh/', options); }
  catch (_) { return {code:0,transient:true,unknown:true}; }
  const code = response.getResponseCode();
  if (code >= 200 && code < 300) {
    try {
      const body = JSON.parse(response.getContentText());
      if (body.topic === settings.topic && body.event === 'message' && typeof body.id === 'string' &&
          /^[A-Za-z0-9_-]{1,128}$/.test(body.id)) return {code,id:body.id};
    } catch (_) { /* 2xx만으로 발행 성공을 단정하지 않습니다. */ }
    return {code,unknown:true};
  }
  const headers = response.getHeaders();
  const seconds = Number(headers['Retry-After'] || headers['retry-after'] || 0);
  return {code, transient:code === 408 || code === 429 || code >= 500,
    waitMinutes:Number.isFinite(seconds) ? Math.max(0,Math.ceil(seconds/60)) : 0};
}

function barreJosa_(word) {
  const s = word.replace(/[\s)\]}'"’”.!?]+$/, ''), c = s.slice(-1), k = c.charCodeAt(0);
  if (k >= 0xAC00 && k <= 0xD7A3) return (k - 0xAC00) % 28 ? '을' : '를';
  if (/[0-9]/.test(c)) return /[013678]/.test(c) ? '을' : '를';
  return /([lmn]|ng)$/i.test(s) ? '을' : '를';
}
