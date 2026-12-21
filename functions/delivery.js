'use strict';

const { randomUUID } = require('node:crypto');

function objectParticle(word) {
  const s = word.replace(/[\s)\]}'"’”.!?]+$/, '');
  const c = s.slice(-1), n = c.charCodeAt(0);
  if (n >= 0xAC00 && n <= 0xD7A3) return (n - 0xAC00) % 28 ? '을' : '를';
  if (/[0-9]/.test(c)) return /[013678]/.test(c) ? '을' : '를';
  return /[lmn]/i.test(c) || /ng$/i.test(s) ? '을' : '를';
}

async function publish({topic, token}, {name, className}, post) {
  let res;
  try {
    res = await post('https://ntfy.sh/', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(14000),
      headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: 'Bearer ' + token },
      body: JSON.stringify({
        topic, title: 'MEN’S BARRE',
        message: name + ' 님이 ' + className + objectParticle(className) + ' 신청하셨습니다.',
        click: 'https://scpa-barre.github.io/admin/'
      })
    });
  } catch (err) {
    // 연결 전 실패만 재시도합니다. 응답 유실 시 성공 여부가 불명확합니다.
    if (['EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT'].includes(err?.cause?.code)) {
      return {state: 'retry', nextAt: new Date(Date.now() + 60000)};
    }
    return {state: 'unknown'};
  }
  const httpStatus = res.status;
  if (res.ok) {
    try {
      const body = await res.json();
      if (body.event === 'message' && body.topic === topic && typeof body.id === 'string' &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(body.id)) {
        return {state: 'accepted', httpStatus, messageId: body.id};
      }
    } catch (_) { /* 응답 본문은 기록하지 않습니다. */ }
    return {state: 'unknown', httpStatus};
  }
  if (httpStatus === 408 || httpStatus === 429 || httpStatus >= 500) {
    const value = res.headers.get('retry-after') || '';
    const now = Date.now();
    const when = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
    const nextAt = new Date(Number.isFinite(when) && when < 253402300800000 ? Math.max(now+60000, when) : now+60000);
    return {state: 'retry', httpStatus, nextAt};
  }
  return {state: 'failed', httpStatus};
}

async function deliver(created, settings, post = fetch) {
  if (!settings || !/^[a-zA-Z0-9_-]{1,64}$/.test(settings.topic || '') ||
      !/^tk_[a-zA-Z0-9_-]{29}$/.test(settings.token || '')) throw new Error('Invalid server configuration');
  const ref = created.ref, db = ref.firestore;
  const seq = created.get('seq');
  if (!Number.isSafeInteger(seq) || seq < 1 || !created.createTime ||
      ref.parent.id !== 'applications' || ref.parent.parent !== null) return 'skipped';
  const attemptId = randomUUID();
  const claim = await db.runTransaction(async tx => {
    const doc = await tx.get(ref);
    if (!doc.exists || !created.createTime.isEqual(doc.createTime) || doc.get('seq') !== seq ||
        doc.get('ntfyDelivery') != null) return null;
    const name = String(doc.get('name') || '').trim();
    const className = String(doc.get('className') || '').trim();
    if (!name || !className) return null;
    // Apps Script는 조회 당시의 문서 버전이 일치할 때만 발송을 맡습니다.
    tx.update(ref, {ntfyDelivery: {state: 'sending', attempts: 1, attemptId,
      at: new Date(), nextAt: new Date(Date.now()+8*60000)}});
    return {name, className};
  });
  if (!claim) return 'skipped';
  // 트랜잭션이 다시 실행돼도 외부 발송은 반복하지 않습니다.
  const result = await publish(settings, claim, post);
  const receipt = {...result, at: new Date(), attempts: 1, attemptId};
  await db.runTransaction(async tx => {
    const doc = await tx.get(ref);
    if (!doc.exists || !created.createTime.isEqual(doc.createTime) || doc.get('seq') !== seq) return;
    const record = doc.get('ntfyDelivery');
    if (record?.state === 'sending' && record.attemptId === attemptId) tx.update(ref, {ntfyDelivery: receipt});
  });
  return result.state;
}

module.exports = { deliver };
