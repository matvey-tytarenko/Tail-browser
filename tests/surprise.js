const {app,Menu,session}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-surprise-')))
const build=Menu.buildFromTemplate
let shortcut
Menu.buildFromTemplate=function(template){
 const command=template.find(item=>item.label==='Tail')?.submenu?.find(item=>item.accelerator==='Ctrl+Shift+F')
 if(command)shortcut=command
 return build.call(this,template)
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
app.once('browser-window-created',(_,win)=>{
 const run=script=>win.webContents.executeJavaScript(script)
 win.webContents.once('did-finish-load',async()=>{
  try{
   await delay(400)
   await run('$("skip").click()')
   const count=()=>run('$("tabs").childElementCount')
   const before=await count()
   // Intercept the request locally so the test never contacts YouTube.
   const request=new Promise(resolve=>{
    session.fromPartition('persist:tail').webRequest.onBeforeRequest({urls:['https://www.youtube.com/*']},(details,done)=>{
     done({cancel:true})
     resolve(details.url)
    })
   })
   assert(shortcut)
   shortcut.click()
   assert.equal(await request,'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
   await delay(400)
   assert.equal(await count(),before+1)
   await run('send("close")')
   await delay(400)
   assert.equal(await count(),before)
   console.log('Fox shortcut and tab restoration OK')
   app.exit(0)
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(process.argv.includes('--packed')?'../dist/release125/win-unpacked/resources/app.asar/main.js':'../main')
setTimeout(()=>app.exit(2),30000)
