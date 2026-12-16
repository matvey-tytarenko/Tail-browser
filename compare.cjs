const fs=require('fs'),path=require('path'),os=require('os'),{spawn,execFileSync}=require('child_process')
const paths={Chrome:'C:/Program Files/Google/Chrome/Application/chrome.exe',Edge:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',Tail:path.resolve('node_modules/electron/dist/electron.exe')}
const sites=['https://www.wikipedia.org/','https://github.com/','https://developer.mozilla.org/en-US/']
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn,ms=20000){
 const end=Date.now()+ms
 do{const result=await fn();if(result)return result;await wait(80)}while(Date.now()<end)
 throw Error('timeout '+fn.toString().slice(0,100))
}
async function test(name,round){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'TailComparison-'))
 const tail=name==='Tail'
 const args=['--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--disable-sync','--no-default-browser-check','--disable-background-mode','--window-size=1320,850',tail?'compare-tail.js':'about:blank']
 const child=spawn(paths[name],args,{env:{...process.env,TAIL_BENCH_PROFILE:profile},stdio:['ignore','ignore','pipe']})
 let socket,log='',rpc
 child.stderr.on('data',data=>log=(log+data).slice(-20000))
 try{
 const endpoint=await until(()=>{
 if(child.exitCode!==null)throw Error('exit '+child.exitCode+' '+log.slice(-300))
 const m=log.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/)
 if(m)return m[1]
 const f=path.join(profile,'DevToolsActivePort')
 if(fs.existsSync(f)){const [p,u]=fs.readFileSync(f,'utf8').trim().split(/\r?\n/);if(u)return 'ws://127.0.0.1:'+p+u}
 },12000)
 socket=new WebSocket(endpoint)
 await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no})
 let id=0
 const pending=new Map()
 socket.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.id)pending.get(msg.id)?.(msg)}
 rpc=(method,params={},sessionId)=>new Promise((ok,no)=>{
 const seq=++id
 const timeout=setTimeout(()=>no(Error(method+' timeout')),15000)
 pending.set(seq,msg=>{clearTimeout(timeout);pending.delete(seq);msg.error?no(Error(msg.error.message)):ok(msg.result)})
 socket.send(JSON.stringify({id:seq,method,params,sessionId}))
 })
 const pages=async()=> (await rpc('Target.getTargets')).targetInfos.filter(t=>t.type==='page'||t.type==='webview')
 const attach=async targetId=>(await rpc('Target.attachToTarget',{targetId,flatten:true})).sessionId
 const evaluate=async(session,expression)=>(await rpc('Runtime.evaluate',{expression,returnByValue:true},session)).result.value
 const first=await until(async()=> (await pages()).find(t=>tail?t.url.endsWith('/index.html'):t.url==='about:blank'))
 const ui=await attach(first.targetId)
 if(tail)await until(()=>evaluate(ui,'!!document.querySelector("#tabs button")'))
 await wait(800)
 const result={round,name,version:(await rpc('Browser.getVersion')).product,sites:[]}
 const sessions=[]
 for(const url of sites){
 let session
 if(tail){
 const prior=(await pages()).map(t=>t.targetId)
 await evaluate(ui,(sessions.length?'tail.send("new");':'')+'tail.send("go",'+JSON.stringify(url)+')')
 const target=await until(async()=> (await pages()).find(t=>!prior.includes(t.targetId)))
 session=await attach(target.targetId)
 }else{
 session=sessions.length?await attach((await rpc('Target.createTarget',{url:'about:blank'})).targetId):ui
 const nav=await rpc('Page.navigate',{url},session)
 if(nav.errorText)throw Error(url+nav.errorText)
 }
 sessions.push(session)
 const row=await until(async()=>{
 const r=await evaluate(session,'(()=>{const n=performance.getEntriesByType("navigation")[0];return n&&n.loadEventEnd&&location.protocol==="https:"?{url:location.href,status:n.responseStatus,title:document.title.slice(0,90),ms:Math.round(n.loadEventEnd),visible:document.visibilityState}:null})()')
 return r
 })
 result.sites.push(row)
 console.log(name,row.status,row.ms,row.title,row.visible)
 }
 await wait(3000)
 const query=command=>JSON.parse(execFileSync('powershell.exe',['-NoProfile','-Command',command+' | ConvertTo-Json -Compress'],{encoding:'utf8'}))
 const all=query('Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CreationDate')
 const start=p=>Number(p.CreationDate.match(/\d+/)[0])
 const root=all.find(p=>p.ProcessId===child.pid)
 const processes=all.filter(p=>p.Name===root.Name&&start(p)>=start(root))
 const ids=new Set([child.pid])
 for(const pid of ids)for(const p of processes)if(p.ParentProcessId===pid)ids.add(p.ProcessId)
 const rows=query('Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Select-Object IDProcess,WorkingSetPrivate').filter(p=>ids.has(p.IDProcess))
 result.memory={mib:Math.round(rows.reduce((sum,p)=>sum+p.WorkingSetPrivate,0)/1048576),measured:rows.length,total:ids.size}
 result.tabs=(await pages()).map(t=>t.url.slice(0,95))
 console.log(name,result.memory,result.tabs)
 fs.appendFileSync('comparison.jsonl',JSON.stringify(result)+'\n')
 }finally{
 if(socket?.readyState===1){
 if(tail){const ui=(await rpc('Target.getTargets')).targetInfos.find(t=>t.url.endsWith('/index.html'));if(ui){const s=await rpc('Target.attachToTarget',{targetId:ui.targetId,flatten:true});socket.send(JSON.stringify({id:90001,method:'Runtime.evaluate',params:{expression:'tail.send("quit")'},sessionId:s.sessionId}))}}
 else socket.send(JSON.stringify({id:90002,method:'Browser.close'}))
 await wait(500);socket.close()
 }
 await until(()=>child.exitCode!==null,5000).catch(()=>{console.log('test process still open',child.pid);child.stderr.destroy();child.unref()})
 }
}
;(async()=>{for(const name of process.argv.slice(3))await test(name,process.argv[2]).catch(e=>console.log(name,e.message))})().catch(e=>{console.error(e);process.exitCode=1})

