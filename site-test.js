const {app,BrowserWindow,shell}=require('electron')
const assert=require('node:assert/strict')
const fs=require('fs')
const dir=process.env.TAIL_TEST_DIR,url=process.env.TAIL_TEST_URL
if(!dir||!url)throw Error('Use run-site-test.cjs')
app.setPath('userData',dir)
app.setPath('desktop',dir)
const sites=require('./site-apps')
const mode=process.env.TAIL_MODE
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn){
 for(let i=0;i<200;i++){const value=await fn();if(value)return value;await wait(30)}
 throw Error('timeout '+fn)
}
app.once('browser-window-created',(_,win)=>{
 win.webContents.on('console-message',e=>{if(e.level==='error')console.log(e.message)})
 win.webContents.once('did-finish-load',async()=>{
 try{
 const run=s=>win.webContents.executeJavaScript(s)
 if(mode==='app'){
 assert.equal(win.webContents.getURL(),url)
 assert.equal(BrowserWindow.getAllWindows().length,1)
 console.log(mode,Math.round(process.uptime()*1000))
 }else{
 const loaded=new Promise(resolve=>app.once('web-contents-created',(_,page)=>page.once('did-finish-load',resolve)))
 await run('send("go",'+JSON.stringify(url)+')')
 await loaded
 assert.equal(win.contentView.children[0].webContents.getURL(),url)
 console.log(mode,Math.round(process.uptime()*1000))
 if(mode==='install'){
 const {Menu}=require('electron')
 const popup=Menu.prototype.popup
 async function choose(label){
  Menu.prototype.popup=function(){this.items.find(i=>i.label===label).click()}
  await run('$("menu").click()')
  await wait(180)
  Menu.prototype.popup=popup
 }
 await choose('История')
 assert(await run('$("records").innerText.includes("Test site")'))
 const page=win.contentView.children[0].webContents
 const downloaded=new Promise(resolve=>page.session.once('will-download',(_,item)=>{
  item.setSavePath(require('path').join(dir,'tail-test.txt'))
  item.once('done',(_,state)=>resolve(state))
 }))
 page.downloadURL(url)
 assert.equal(await downloaded,'completed')
 await choose('Загрузки')
 assert(await run('$("libraryTitle").innerText==="Загрузки"'))
 assert(await run('$("records").innerText.includes("tail-test.txt")'))
 await choose('Настройки')
 assert(await run('$("library").hidden'))
 await choose('Установить как приложение')
 await run('$("appName").value="Проверка";$("installButton").click()')
 await wait(600)
 console.log('notice',await run('$("appNote").textContent'))
 const a=sites.list()[0]
 assert(a)
 const link=shell.readShortcutLink(sites.shortcut(a))
 assert(link.args.endsWith('--tail-site='+a.id))
 fs.writeFileSync(dir+'/id',a.id)
 const other=await until(()=>BrowserWindow.getAllWindows().find(w=>w!==win))
 assert.equal(other.webContents.getURL(),url)
 await run('tail.sites("open",{id:"'+a.id+'"})')
 assert.equal(BrowserWindow.getAllWindows().length,2)
 win.close();await wait(150)
 assert(!other.isDestroyed())
 console.log('installed, shortcut, reuse, independent window OK')
 }
 if(mode==='remove'){
 const a=sites.list()[0]
 sites.remove(a)
 assert(!fs.existsSync(sites.shortcut(a)))
 assert.equal(sites.list().length,0)
 console.log('removal OK')
 }
 }
 app.exit(0)
 }catch(e){console.error(e);app.exit(1)}
 })
})
require('./main')
setTimeout(()=>app.exit(2),12000)

