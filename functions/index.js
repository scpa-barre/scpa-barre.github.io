'use strict';

const { initializeApp } = require('firebase-admin/app');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { defineSecret } = require('firebase-functions/params');
const { deliver } = require('./delivery');
const config = defineSecret('BARRE_NTFY');
initializeApp({projectId: 'scpa-barre'});

exports.barreApplicationCreated = onDocumentCreated({
  document: 'applications/{applicationId}',
  database: '(default)',
  region: 'asia-northeast3',
  serviceAccount: 'barre-notify@scpa-barre.iam.gserviceaccount.com',
  secrets: [config],
  minInstances: 0, maxInstances: 2, concurrency: 4, cpu: 1,
  memory: '256MiB', timeoutSeconds: 60,
  ingressSettings: 'ALLOW_INTERNAL_ONLY',
  // 재시도와 누락 확인은 기존 1분 작업에서 한 번씩 처리합니다.
  retry: false
}, async event => {
  try {
    if (!event.data || event.project !== 'scpa-barre' || event.database !== '(default)') return;
    const state = await deliver(event.data, JSON.parse(config.value()));
    console.info('barre-notify', state);
  } catch (_) {
    // 예외 메시지와 이벤트 경로에 연락처가 포함될 수 있습니다.
    console.error('barre-notify: check configuration or delivery record');
  }
});
