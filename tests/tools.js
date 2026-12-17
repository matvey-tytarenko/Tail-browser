const {app}=require('electron')
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('node:assert/strict')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-tools-')))
app.commandLine.appendSwitch('host-resolver-rules','MAP ads.doubleclick.net 127.0.0.1')
app.commandLine.appendSwitch('no-proxy-server')
let requests=0
const server=require('http').createServer((req,res)=>{
 if(req.url==='/ad.js'){
  requests++
  res.setHeader('content-type','application/javascript')
  return res.end('window.adLoaded=true')
 }
 res.setHeader('content-type','text/html;charset=utf-8')
 res.end('<title>Tail Tools</title><p>Hello world!</p><div class="ad-slot">Advertisement</div><input value="Hello"><code>hello</code><script src="http://ads.doubleclick.net:'+server.address().port+'/ad.js"></script>')
})
server.listen(0,'127.0.0.1')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
app.once('browser-window-created',(_,win)=>{
 win.webContents.once('did-finish-load',async()=>{
  try{
   const run=s=>win.webContents.executeJavaScript(s)
   const click=async selector=>{await run('document.querySelector('+JSON.stringify(selector)+').click()');await delay(220)}
   await delay(400)
   await click('#skip')
   await run('send("go","http://127.0.0.1:'+server.address().port+'/")')
   for(let i=0;i<100;i++){
    const w=win.contentView.children[0]?.webContents
    if(w?.getTitle()==='Tail Tools'&&!w.isLoading())break
    await delay(100)
   }
   const page=s=>win.contentView.children[0].webContents.executeJavaScript(s)
   await click('#menu')
   await click('#drawer button[title="Блокировка рекламы"]')
   const state=await run('tail.tools("shield")')
   console.log(state)
   assert.equal(state.count,1)
   assert.equal(requests,0)
   assert.equal(await page('getComputedStyle(document.querySelector(".ad-slot")).display'),'none')
   await click('#drawer button[title="Выключить на сайте"]')
   await click('#drawer button[title="Обновить страницу"]')
   for(let i=0;i<100&&!requests;i++)await delay(100)
   assert.equal(requests,1)
   assert(await page('window.adLoaded'))
   console.log('Site exception OK')
   await click('#menu')
   await click('#drawer button[title="Переводчик"]')
   await click('.translateBox .launchExtension')
   for(let i=0;i<60;i++){
    if(await run('$("translationResult").textContent.startsWith("Готово")'))break
    await delay(150)
   }
   console.log(await run('$("translationResult").textContent'))
   const result=await page('document.querySelector("p").innerText')
   console.log(result)
   assert(/[а-я]/i.test(result))
   assert.equal(await page('document.querySelector("code").innerText'),'hello')
   assert.equal(await page('document.querySelector("input").value'),'Hello')
   await click('.translateBox button:nth-of-type(2)')
   assert.equal(await page('document.querySelector("p").innerText'),'Hello world!')
   const reverse=await run('tail.tools("text","en","Доброе утро!",current.id)')
   console.log(reverse)
   assert(/[a-z]/i.test(reverse.text||''))
   app.exit()
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(process.argv.includes('--packed')?'../dist/release125/win-unpacked/resources/app.asar/main.js':'../main')
setTimeout(()=>app.exit(2),60000)
