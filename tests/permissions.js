const {app,dialog,BrowserWindow,session}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-permission-')))
app.commandLine.appendSwitch('use-fake-device-for-media-stream')
const permissions=require('../permissions')
const server=require('node:http').createServer((req,res)=>{
 res.setHeader('content-type','text/html');res.end('<title>Permission Test</title>')
})
server.listen(0,'127.0.0.1')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
let count=0
let answer={response:0,checkboxChecked:false}
dialog.showMessageBox=async(_,options)=>{
 count++
 console.log('prompt',options.message,options.detail.split('\n')[2])
 return answer
}
app.once('browser-window-created',(_,win)=>{
 const run=script=>win.webContents.executeJavaScript(script)
 win.webContents.once('did-finish-load',async()=>{
 try{
 const site='http://127.0.0.1:'+server.address().port
 await delay(400)
 await run('$("skip").click()')
 await delay(200)
 await run('send("go","'+site+'/")')
 await delay(900)
 const w=win.contentView.children[0].webContents
 const get=types=>w.executeJavaScript('navigator.mediaDevices.getUserMedia('+JSON.stringify(types)+').then(s=>{s.getTracks().forEach(t=>t.stop());return "ok"},e=>e.name)')
 assert.equal(await get({audio:true}),'NotAllowedError')
 assert.equal(count,1)
 answer={response:1,checkboxChecked:false}
 assert.equal(await get({audio:true}),'ok')
 assert.equal(count,2)
 answer.checkboxChecked=true
 assert.equal(await get({video:true}),'ok')
 assert.equal(count,3)
 assert.equal(await get({video:true}),'ok')
 assert.equal(count,3)
 assert.equal(await get({audio:true,video:true}),'ok')
 assert.equal(count,4)
 assert.equal(permissions.settings().sites[site].audio,'allow')
 await run('panel();$("privacy").open=true')
 await delay(300)
 assert.equal(await run('sitePicker.value'),site)
 assert.equal(await run('$("exceptions").children.length'),4)
 await run('const box=$("permissionRules").querySelector("select");box.value="block";box.onchange();$("done").click()')
 await delay(300)
 assert.equal(await get({audio:true}),'NotAllowedError')
 assert.equal(count,4)
 permissions.settings({reset:true})
 assert.equal(Object.keys(permissions.settings().sites).length,0)
 console.log('permissions OK')
 app.exit(0)
 }catch(e){console.error(e);app.exit(1)}
 })
})
require('../main')
setTimeout(()=>app.exit(2),22000)
