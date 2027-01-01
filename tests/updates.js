const {app,shell}=require('electron')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const assert=require('node:assert/strict')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-update-')))
const {newer}=require('../updates')
assert(newer('1.10.0','1.9.9'))
assert(!newer('1.1.0','1.1.0'))
assert(!newer('1.1.0-beta','1.0.0'))
let opened
shell.openExternal=async url=>{opened=url}
let version='1.1.0'
global.fetch=async()=>({ok:true,json:async()=>({version,tag:"linux-"+version})})
app.once('browser-window-created',(_,win)=>{
 win.webContents.once('did-finish-load',async()=>{
 try{
 const run=s=>win.webContents.executeJavaScript(s)
 await run('checkVersion()')
 assert(await run('badge.hidden'))
 version='1.3.0'
 await run('checkVersion()')
 assert(await run('!badge.hidden&&badge.textContent.includes("1.3.0")'))
 await run('tail.updates("open")')
 assert.equal(opened,'https://github.com/matvey-tytarenko/Tail-browser/releases/tag/'+(process.platform==='linux'&&process.arch==='x64'?'linux-':'v')+'1.3.0')
 console.log('Update notification OK')
 app.exit()
 }catch(e){console.error(e);app.exit(1)}
 })
})
require('../main')
