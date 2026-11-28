/* Offline localhost regression suite. Speech/LLM responses and recorder bytes are simulated;
 * real Chrome microphone tracks, 3D movement, pathfinding and UI are exercised.
 * PLAYWRIGHT_MODULE may point to a separately installed Playwright module.
 */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.TEST_BASE_URL || 'http://localhost:8770';
(async () => {
 const browser = await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 try {
  const page = await browser.newPage({viewport:{width:800,height:600},deviceScaleFactor:0.5});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(process.env.TEST_PROCEDURAL==='1') {
   await page.route(/https:\/\/(api\.polyhaven\.com|dl\.polyhaven\.org)\//,r=>r.abort());
   await page.route('**/avatars/**/*.fbx',r=>r.abort());
  }
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.Lift3D?.loaded,null,{timeout:180000});
  await page.waitForFunction(()=>document.body.classList.contains('menu-open'));
  await page.evaluate(()=>Lift3D.startFreePlay());
  await page.waitForFunction(()=>Lift3D._debug().state==='guided');
  const teleport=async(x=0,z=2,yaw=0)=>{await page.evaluate(p=>Lift3D._teleport(p.x,p.z,p.yaw),{x,z,yaw});await page.waitForTimeout(150)};
  const pos=()=>page.evaluate(()=>Lift3D._debug().player);
  const near=(a,b)=>assert.ok(Math.abs(a-b)<0.12,`${a} should be near ${b}`);
  await teleport();
  await page.keyboard.down('w');await page.waitForFunction(()=>Lift3D._debug().player.z<1.9);await page.keyboard.up('w');
  assert.equal(await page.locator('#voiceNavControls').isVisible(),false);
  console.log('PASS: WASD unchanged; indicator hidden in lobby');
  // A key released after focus enters a form must not remain held in the world.
  await teleport();await page.keyboard.down('w');
  await page.waitForFunction(()=>Lift3D._debug().player.z<1.9);
  await page.evaluate(()=>{const i=document.createElement('input');i.id='wasdFocusTest';document.body.append(i);i.focus()});
  await page.keyboard.up('w');
  await page.evaluate(()=>document.getElementById('wasdFocusTest').remove());
  const focusRelease=await pos();await page.waitForTimeout(500);
  near((await pos()).z,focusRelease.z);
  console.log('PASS: releasing movement keys inside a form cannot leave WASD stuck');
  for(const [key,axis,sign]of[['w','z',-1],['s','z',1],['a','x',-1],['d','x',1]]){
   await teleport();const before=await pos();
   await page.keyboard.down(key);
   await page.waitForFunction(({axis,start,sign})=>(Lift3D._debug().player[axis]-start)*sign>0.15,{axis,start:before[axis],sign});
   await page.keyboard.up(key);const stopped=await pos();await page.waitForTimeout(250);
   near((await pos())[axis],stopped[axis]);
  }
  await teleport();await page.keyboard.down('w');await page.waitForFunction(()=>Lift3D._debug().player.z<1.9);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));const blurPosition=await pos();
  await page.waitForTimeout(300);near((await pos()).z,blurPosition.z);
  await page.keyboard.up('w');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await teleport(0,6.6);await page.keyboard.down('s');await page.waitForTimeout(500);await page.keyboard.up('s');assert.ok((await pos()).z<=6.72);
  console.log('PASS: all WASD directions, key release, focus loss and wall collision');
  const unavailable=await page.request.post(base+'/api/navigation/speech',{data:{data:'AAAA'}});assert.equal(unavailable.status(),503);
  await page.evaluate(()=>{
   window.navRecorders=[];
   window.navAudio=[];
   window.Audio=class {
    constructor(){this.paused=true;navAudio.push(this)}
    play(){this.playedUrl=this.src;this.paused=false;this.timer=setTimeout(()=>{this.paused=true;this.onended?.()},80);return Promise.resolve()}
    pause(){this.paused=true;clearTimeout(this.timer)}
    removeAttribute(){this.src=''}
    load(){}
   };
   window.MediaRecorder=class {
    static isTypeSupported(){return true}
    constructor(stream){this.stream=stream;this.state='inactive';this.mimeType='audio/webm';navRecorders.push(this)}
    start(){this.state='recording'}
    stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob([new Uint8Array(512)])});this.onstop?.()})}
   };
  });
  let spoken='forward', speechCalls=0, resolverCalls=0, selected='place:food', delay=0;
  await page.route('**/api/navigation/speech',async r=>{
   speechCalls++;assert.ok(r.request().postDataJSON().data.length>100);
   if(delay)await new Promise(done=>setTimeout(done,delay));
   await r.fulfill({json:{text:spoken}}).catch(()=>{});
  });
  await page.route('**/api/navigation/resolve',r=>{
   resolverCalls++;assert.ok(r.request().postDataJSON().targets.some(t=>t.id===selected));
   return r.fulfill({json:{target_id:selected,message:''}});
  });
  const hold=async()=>{await page.keyboard.up('m');await page.keyboard.down('m');await page.waitForFunction(()=>VoiceNav._debug().listening)};
  const submit=async text=>{spoken=text;await hold();await page.keyboard.up('m');await page.waitForFunction(()=>!VoiceNav._debug().pending)};
  await teleport();await hold();
  assert.equal(speechCalls,0);near((await pos()).z,2);
  await page.keyboard.up('m');
  assert.match(await page.evaluate(()=>navAudio.at(-1).playedUrl),/kind=processing/);
  assert.equal(await page.evaluate(()=>navRecorders.at(-1).stream.getTracks().every(t=>t.readyState==='ended')),true);
  await page.waitForFunction(()=>!VoiceNav._debug().pending&&!Lift3D._debug().voiceMovement);
  near((await pos()).z,1);
  console.log('PASS: no action while speaking; release stops mic and submits final recorder chunk; walking continues with M released');
  for(const [text,x,z,yaw]of[['back',0,3,0],['step left',-1,2,0],['step right',1,2,0],['turn left',0,2,Math.PI/4],['turn right',0,2,-Math.PI/4],['turn around',0,2,Math.PI]]){
   await teleport();await submit(text);await page.waitForFunction(()=>!Lift3D._debug().voiceMovement);
   const p=await pos();near(p.x,x);near(p.z,z);near(p.yaw,yaw);
  }
  console.log('PASS: all step and turn controls work after release');
  await page.evaluate(()=>Lift3D._goRoof());
  await page.waitForFunction(()=>!document.getElementById('voiceNavPrompt').hidden);
  assert.equal(await page.evaluate(()=>Lift3D._debug().state),'roofArrive');
  assert.equal(await page.locator('#voiceNavControls').isVisible(),true);
  assert.match(await page.locator('#voiceNavPrompt').textContent(),/Hold M/);
  await page.screenshot({path:'/private/tmp/rapport-navigation-arrival.png'});
  console.log('PASS: rooftop lift opening immediately shows Hold M prompt before stepping out');
  await page.waitForFunction(()=>Lift3D.navigationTargets().some(t=>t.id==='place:food'));
  spoken="I'd like some food";await hold();await page.keyboard.up('m');
  await page.waitForFunction(()=>Lift3D._debug().state==='roam'&&!!Lift3D._debug().voiceRoute);
  assert.equal(await page.evaluate(()=>VoiceNav._debug().enabled),false);
  await page.keyboard.press('d');
  assert.equal(await page.evaluate(()=>Lift3D._debug().voiceRoute),null);
  console.log('PASS: hands-free route leaves the opening lift and continues onto rooftop; WASD cancels it');
  await teleport(401.6,-4.5);await page.waitForFunction(()=>Lift3D._debug().state==='roam');
  await page.waitForFunction(()=>Lift3D.navigationTargets().some(t=>t.id==='place:food'));
  spoken="I'd like some food";await hold();
  assert.equal(await page.evaluate(()=>document.getElementById('voiceNavPrompt').hidden),true);
  const audioStart=await page.evaluate(()=>navAudio.length);
  await page.keyboard.up('m');await page.waitForFunction(()=>!!Lift3D._debug().voiceRoute);
  await page.waitForFunction(start=>navAudio.slice(start).some(a=>a.playedUrl?.includes('kind=moving')),audioStart);
  const spokenUrls=await page.evaluate(start=>navAudio.slice(start).map(a=>a.playedUrl),audioStart);
  assert.match(spokenUrls[0],/kind=processing/);assert.match(spokenUrls[1],/kind=moving.*target=place%3Afood/);
  assert.equal(await page.evaluate(()=>VoiceNav._debug().enabled),false);
  await page.waitForFunction(()=>!Lift3D._debug().voiceRoute);
  assert.ok(Math.hypot((await pos()).x-401.6,(await pos()).z+7.4)<1.7);
  assert.ok(resolverCalls>0);
  console.log('PASS: first M press dismisses prompt; natural destination walks hands-free to food');
  console.log('PASS: processing audio starts on release; destination audio follows only after a confirmed route');
  for(const key of ['w','a','s','d']){
   await teleport(401.6,-4.5);
   assert.equal(await page.evaluate(()=>Lift3D.navigateTo('place:food').ok),true);
   await page.keyboard.down(key);
   assert.equal(await page.evaluate(()=>Lift3D._debug().voiceRoute),null);
   await page.keyboard.up(key);
  }
  console.log('PASS: W, A, S and D each immediately cancel an active automatic route');
  await teleport(401.6,-4.5);spoken="I'd like some food";await hold();await page.keyboard.up('m');
  await page.waitForFunction(()=>!!Lift3D._debug().voiceRoute);
  await page.keyboard.down('m');
  assert.equal(await page.evaluate(()=>Lift3D._debug().voiceRoute),null);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await page.keyboard.up('m');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  assert.equal(await page.evaluate(()=>VoiceNav._debug().enabled),false);
  console.log('PASS: pressing M again cancels walking; blur stops recording without submitting');
  for(const key of ['w','a','s','d']){
   await teleport(400,6.5);delay=700;spoken='forward';await hold();
   const sent=page.waitForRequest('**/api/navigation/speech');await page.keyboard.up('m');await sent;
   await page.keyboard.down(key);await page.keyboard.up(key);await page.waitForTimeout(900);
   assert.equal(await page.evaluate(()=>Lift3D._debug().voiceMovement),null);
   assert.equal(await page.evaluate(()=>Lift3D._debug().voiceRoute),null);
   assert.equal(await page.evaluate(()=>navAudio.every(a=>a.paused)),true);
  }
  delay=0;
  console.log('PASS: each WASD key cancels pending transcription; late replies cannot restart movement');
  await page.evaluate(()=>{const i=document.createElement('input');i.id='navInput';document.body.append(i);i.focus()});
  await page.keyboard.press('m');assert.equal(await page.evaluate(()=>VoiceNav._debug().enabled),false);
  assert.equal(await page.locator('#navInput').inputValue(),'m');await page.evaluate(()=>document.getElementById('navInput').remove());
  const beforeBlur=speechCalls;await hold();await page.evaluate(()=>VoiceNav.pauseConversation());await page.keyboard.up('m');await page.evaluate(()=>VoiceNav.resumeConversation());
  assert.equal(speechCalls,beforeBlur);assert.equal(await page.evaluate(()=>VoiceNav._debug().enabled),false);
  await page.evaluate(()=>Lift3D._goRoof());await page.waitForFunction(()=>!document.getElementById('voiceNavPrompt').hidden);
  console.log('PASS: typing M does not activate mic; conversations discard capture; next rooftop arrival shows prompt again');
  assert.deepEqual(errors,[]);console.log('PASS: no browser JavaScript errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
