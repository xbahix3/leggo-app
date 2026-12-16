import"./modulepreload-polyfill-P2Xu9kJm.js";function e(e,t){let n=new ArrayBuffer(44+e.length*2),r=new DataView(n),i=(e,t)=>[...t].forEach((t,n)=>r.setUint8(e+n,t.charCodeAt(0)));i(0,`RIFF`),r.setUint32(4,36+e.length*2,!0),i(8,`WAVE`),i(12,`fmt `),r.setUint32(16,16,!0),r.setUint16(20,1,!0),r.setUint16(22,1,!0),r.setUint32(24,t,!0),r.setUint32(28,t*2,!0),r.setUint16(32,2,!0),r.setUint16(34,16,!0),i(36,`data`),r.setUint32(40,e.length*2,!0);for(let t=0;t<e.length;t++){let n=Math.max(-1,Math.min(1,e[t]??0));r.setInt16(44+t*2,n<0?n*32768:n*32767,!0)}return new Uint8Array(n)}function t(e,t,n=16e3){let r=new Float32Array(t*n),i=440+e*110;for(let a=.5;a<t;a+=5)for(let t=0;t<e;t++){let e=Math.floor((a+t*.28)*n),o=Math.floor(.16*n);for(let t=0;t<o&&e+t<r.length;t++){let a=Math.sin(Math.PI*t/o);r[e+t]=.25*a*Math.sin(2*Math.PI*i*t/n)}}return r}async function n(){return(await navigator.storage.getDirectory()).getDirectoryHandle(`proof`,{create:!0})}async function r(e,t){let r=await(await(await n()).getFileHandle(e,{create:!0})).createWritable();await r.write(t),await r.close()}async function i(e){try{return await(await(await n()).getFileHandle(e)).getFile()}catch{return null}}async function a(){await(await navigator.storage.getDirectory()).removeEntry(`proof`,{recursive:!0}).catch(()=>void 0)}var o=`leggo-proof-log`,s=3,c=e=>document.querySelector(e);function l(e){let t=`${new Date().toLocaleTimeString()}  ${e}`,n=JSON.parse(localStorage.getItem(o)??`[]`);n.push(t),localStorage.setItem(o,JSON.stringify(n.slice(-400))),u()}function u(){let e=JSON.parse(localStorage.getItem(o)??`[]`);c(`#log`).textContent=e.slice().reverse().join(`
`)}document.querySelector(`#proof`).innerHTML=`
  <main>
    <h1>Leggo proof</h1>
    <p class="muted">Milestone 0. These checks run only on this phone. Nothing is uploaded.</p>

    <section>
      <h2>1. This device</h2>
      <dl id="device"></dl>
      <button id="persist">Ask to keep storage</button>
    </section>

    <section>
      <h2>2. Listening with the screen locked</h2>
      <p>Three test chapters are made on this phone. Each plays a soft beep pattern every 5 seconds:
      one beep for chapter 1, two for chapter 2, three for chapter 3. Start, lock the phone, and listen.
      The chapter should change on its own.</p>
      <label>Chapter length
        <select id="len">
          <option value="60">1 minute</option>
          <option value="300" selected>5 minutes</option>
          <option value="600">10 minutes</option>
        </select>
      </label>
      <div class="row">
        <button id="prepare">Prepare chapters</button>
        <button id="play" disabled>Play</button>
        <button id="pause" disabled>Pause</button>
      </div>
      <p id="now" class="now">Not playing</p>
      <audio id="audio" preload="auto" playsinline></audio>
      <p class="muted">Then try: lock-screen previous and next, a phone call or Siri, headphones out and back in.</p>
    </section>

    <section>
      <h2>3. Results</h2>
      <div class="row">
        <button id="copy">Copy results</button>
        <button id="clear">Clear</button>
      </div>
      <pre id="log" aria-live="polite"></pre>
    </section>
  </main>`;async function d(){let e=c(`#device`),t=(t,n)=>{let r=document.createElement(`dt`);r.textContent=t;let i=document.createElement(`dd`);i.textContent=n,e.append(r,i)};t(`Opened from Home Screen`,matchMedia(`(display-mode: standalone)`).matches||navigator.standalone===!0?`yes`:`no (Safari tab)`),t(`Storage kept`,String(await navigator.storage?.persisted?.()??`unknown`));let n=await navigator.storage?.estimate?.();if(n&&t(`Storage used / allowed`,`${((n.usage??0)/1e6).toFixed(1)} MB / ${((n.quota??0)/1e9).toFixed(1)} GB`),t(`Private file storage (OPFS)`,`getDirectory`in(navigator.storage??{})?`yes`:`no`),t(`WebGPU`,`gpu`in navigator?`yes`:`no`),t(`Lock-screen controls (Media Session)`,`mediaSession`in navigator?`yes`:`no`),typeof AudioEncoder<`u`)for(let[e,n]of[[`AAC encoder`,`mp4a.40.2`],[`Opus encoder`,`opus`]])try{t(e,(await AudioEncoder.isConfigSupported({codec:n,sampleRate:24e3,numberOfChannels:1,bitrate:48e3})).supported?`yes`:`no`)}catch{t(e,`no`)}else t(`Audio encoder (WebCodecs)`,`no`);t(`System Italian voices`,String(speechSynthesis.getVoices().filter(e=>e.lang.startsWith(`it`)).length)),t(`Browser`,navigator.userAgent)}var f=c(`#audio`),p=0,m=null;async function h(e,t){let n=await i(`chapter-${e+1}.wav`);if(!n)l(`Chapter ${e+1} file missing`);else if(p=e,m&&URL.revokeObjectURL(m),m=URL.createObjectURL(n),f.src=m,`mediaSession`in navigator&&(navigator.mediaSession.metadata=new MediaMetadata({title:`Test chapter ${e+1}`,artist:`Leggo proof`,album:`Milestone 0`,artwork:[{src:`../icons/icon-512.png`,sizes:`512x512`,type:`image/png`}]})),c(`#now`).textContent=`Chapter ${e+1} of ${s}`,t)try{await f.play()}catch(t){l(`Could not start chapter ${e+1}: ${t.name}`)}}if(c(`#prepare`).addEventListener(`click`,async()=>{let n=Number(c(`#len`).value);c(`#prepare`).setAttribute(`disabled`,``);let i=performance.now();await a();for(let i=0;i<s;i++)await r(`chapter-${i+1}.wav`,e(t(i+1,n),16e3));l(`Prepared ${s} chapters of ${n/60} min in ${Math.round(performance.now()-i)} ms`),c(`#prepare`).removeAttribute(`disabled`),c(`#play`).removeAttribute(`disabled`),c(`#pause`).removeAttribute(`disabled`),await h(0,!1)}),c(`#play`).addEventListener(`click`,()=>void f.play()),c(`#pause`).addEventListener(`click`,()=>f.pause()),f.addEventListener(`play`,()=>l(`Play (chapter ${p+1})`)),f.addEventListener(`pause`,()=>l(`Pause (chapter ${p+1}) at ${Math.round(f.currentTime)} s`)),f.addEventListener(`ended`,()=>{l(`Chapter ${p+1} ended; screen ${document.visibilityState===`hidden`?`locked or hidden`:`visible`}`),p+1<s?h(p+1,!0).then(()=>l(`Moved to chapter ${p+1} on its own`)):l(`All chapters finished`)}),f.addEventListener(`stalled`,()=>l(`Audio stalled`)),f.addEventListener(`error`,()=>l(`Audio error ${f.error?.code??``}`)),document.addEventListener(`visibilitychange`,()=>l(`Screen ${document.visibilityState===`hidden`?`locked or app hidden`:`visible again`}`)),`mediaSession`in navigator){let e=navigator.mediaSession;e.setActionHandler(`play`,()=>{l(`Lock screen: play`),f.play()}),e.setActionHandler(`pause`,()=>{l(`Lock screen: pause`),f.pause()}),e.setActionHandler(`previoustrack`,()=>{l(`Lock screen: previous`),h(Math.max(0,p-1),!0)}),e.setActionHandler(`nexttrack`,()=>{l(`Lock screen: next`),h(Math.min(2,p+1),!0)})}c(`#persist`).addEventListener(`click`,async()=>{let e=await navigator.storage?.persist?.();l(`Storage kept: ${String(e)}`)}),c(`#copy`).addEventListener(`click`,async()=>{let e=[...document.querySelectorAll(`#device dt`)].map(e=>`${e.textContent}: ${e.nextElementSibling?.textContent??``}`).join(`
`);await navigator.clipboard.writeText(`${e}\n\n${c(`#log`).textContent??``}`),l(`Results copied`)}),c(`#clear`).addEventListener(`click`,()=>{localStorage.removeItem(o),u()}),(async()=>{await d(),u(),await i(`chapter-1.wav`)&&(c(`#play`).removeAttribute(`disabled`),c(`#pause`).removeAttribute(`disabled`),await h(0,!1))})();
//# sourceMappingURL=proof-CP3P-BJB.js.map