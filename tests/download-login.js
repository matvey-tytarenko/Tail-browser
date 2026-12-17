const {app,session}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tail-fox-'))
app.setPath('userData',dir)
const server=require('node:http').createServer((req,res)=>{
 if(req.url==='/file'){
  res.writeHead(200,{'Content-Disposition':'attachment; filename=demo.txt','Content-Length':1048576,'Content-Type':'application/octet-stream'})
  res.write('a'.repeat(524288))
  setTimeout(()=>res.end('b'.repeat(524288)),2700)
 }else res.end('<title>Tail fixture</title>')
}).listen(0,'127.0.0.1')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function until(check){
 for(let i=0;i<80;i++){if(await check())return;await delay(80)}
 throw Error(String(check))
}
app.once('browser-window-created',(_,win)=>{
 const run=s=>win.webContents.executeJavaScript(s)
 win.webContents.once('did-finish-load',async()=>{
  try{
   const url='http://127.0.0.1:'+server.address().port
   win.webContents.on('console-message',e=>console.log(e.message))
   await delay(400)
   await run('$("skip").click()')
   await run('send("go","'+url+'/")')
   await until(()=>win.contentView.children[0]?.webContents.getTitle()==='Tail fixture')
   const w=win.contentView.children[0].webContents
   const page=s=>w.executeJavaScript(s,true)
   console.log('WebAuthn platform:',await page('PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()'))
   assert(await page('window.onmessage=e=>window.reply=e.data; window.child=open("about:blank","auth","width=500,height=600"); !!child'))
   await page('child.location.href="/callback";true')
   await until(()=>page('child.location.pathname==="/callback"'))
   await page('child.opener.postMessage("ok",location.origin);child.close()')
   await until(()=>page('window.reply==="ok"'))
   console.log('popup ok')
   await run('send("new")')
   await run('send("go","'+url+'/other")')
   await until(()=>win.contentView.children.length===2)
   const other=win.contentView.children.find(v=>v.webContents!==w).webContents
   other.close()
   await until(()=>run('$("tabs").childElementCount===1'))
   assert.equal(await page('document.title'),'Tail fixture')
   console.log('tab recovery ok')
   const dest=path.join(dir,'demo.txt')
   session.fromPartition('persist:tail').once('will-download',(_,item)=>{item.setSavePath(dest)})
   w.downloadURL(url+'/file')
   const label='$("downloadFox").querySelector("span").textContent'
   await until(()=>run('!$("downloadFox").hidden'))
   assert(await run('!$("downloadFox").hidden && ($("downloadFox").getAnimations({subtree:true}).length>0)===motionEnabled()'))
   await until(()=>run(label+'.includes("50 %")'))
   await until(()=>run(label+'==="Загружено"'))
   assert.equal(fs.statSync(dest).size,1048576)
   await run('$("downloadFox").click()')
   await until(()=>run('document.body.innerText.includes("demo.txt")'))
   const {shell,dialog}=require('electron')
   const calls=[]
   shell.openPath=async file=>{calls.push(['open',file]);return ''}
   shell.showItemInFolder=file=>calls.push(['show',file])
   let response=1
   dialog.showMessageBox=async(_,options)=>{
    calls.push(['confirm',options.detail])
    return {response}
   }
   const click=action=>run('document.querySelector("[data-file-action='+action+']").click()')
   await click('open')
   await until(()=>calls.length===1)
   await click('show')
   await until(()=>calls.length===2)
   await click('trash')
   await until(()=>calls.length===3)
   assert.deepEqual(calls,[['open',dest],['show',dest],['confirm',dest]])
   assert(fs.existsSync(dest))
   await until(()=>run('!!document.querySelector("[data-file-action=trash]:enabled")'))
   response=0
   await click('trash')
   await until(()=>!fs.existsSync(dest))
   await until(()=>run('!document.querySelector("[data-file-action]")'))
   console.log('download actions ok')
   app.exit(0)
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(process.argv.includes('--packed')?'../dist/release125/win-unpacked/resources/app.asar/main.js':'../main')
setTimeout(()=>app.exit(2),45000)
