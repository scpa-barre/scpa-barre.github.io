'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deliver } = require('./delivery');
const settings = {topic:'test_only', token:'tk_' + 'x'.repeat(29)};
const success = () => Response.json({id:'ok1',topic:settings.topic,event:'message'});
function scenario() {
  const time = {isEqual:other=>other === time};
  const data = {seq:99,name:'테스트',className:'일요반',phone:'HIDDEN',note:'HIDDEN',confirmed:false};
  const live = {exists:true,get:k=>data[k],createTime:time};
  let tail = Promise.resolve();
  const ref = {parent:{id:'applications',parent:null},firestore:{runTransaction(fn) {
    const run = tail.then(()=>fn({get:async()=>live,update:(r,values)=>{
      assert.equal(r,ref);assert.deepEqual(Object.keys(values),['ntfyDelivery']);Object.assign(data,values);
    }}));
    tail = run.catch(()=>{});
    return run;
  }}};
  return {created:{ref,get:k=>k==='seq'?99:undefined,createTime:time},data,live};
}

test('동시 도착 및 중복 이벤트, 개인정보 최소화',async()=>{
  const {data,created}=scenario();let count=0;
  const post=async(url,options)=>{
    ++count;assert.equal(url,'https://ntfy.sh/');assert.equal(options.redirect,'manual');
    assert.equal(options.headers.Authorization,'Bearer '+settings.token);
    const payload=JSON.parse(options.body);
    assert.equal(payload.message,'테스트 님이 일요반을 신청하셨습니다.');
    assert(!options.body.includes('HIDDEN') && !options.body.includes(settings.token));
    assert.equal(data.ntfyDelivery.state,'sending');data.confirmed=true;
    return success();
  };
  const states=await Promise.all([deliver(created,settings,post),deliver(created,settings,post)]);
  assert.equal(count,1);assert.deepEqual(states.sort(),['accepted','skipped']);
  assert.equal(data.ntfyDelivery.messageId,'ok1');assert.equal(data.confirmed,true);
  assert.equal(await deliver(created,settings,post),'skipped');assert.equal(count,1);
});
test('취소, 재접수, 이미 처리 중이거나 처리된 신청은 건너뜀',async()=>{
  for(const change of [s=>s.live.exists=false,s=>s.live.createTime={},s=>s.data.seq=100,
    ...['sending','retry','accepted','unknown','failed'].map(state=>s=>s.data.ntfyDelivery={state})]){
    const s=scenario();change(s);assert.equal(await deliver(s.created,settings,()=>assert.fail()),'skipped');
  }
  const s=scenario();await assert.rejects(deliver(s.created,{topic:'test_only'},()=>assert.fail()));
  assert.equal(s.data.ntfyDelivery,undefined);
});
test('실패, 한도 초과, 불명확한 접수 결과를 구분하고 기존 재시도 일정과 호환',async()=>{
  for(const [status,state] of [[429,'retry'],[503,'retry'],[403,'failed'],[200,'unknown'],[0,'unknown']]){
    const {data,created}=scenario(), before=Date.now();
    const result=await deliver(created,settings,async()=>{
      if(!status) throw new Error('응답 유실');
      return Response.json({},{status,headers:{'Retry-After':'180'}});
    });
    assert.equal(result,state);assert.equal(data.ntfyDelivery.attempts,1);
    if(state==='retry')assert(data.ntfyDelivery.nextAt.getTime()>=before+180000);
    else assert(!data.ntfyDelivery.nextAt);
  }
});
