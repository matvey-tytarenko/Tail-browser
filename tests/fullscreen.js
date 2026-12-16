const {app}=require('electron')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const assert=require('node:assert/strict')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-video-')))
app.commandLine.appendSwitch('mute-audio')
const server=require('node:http').createServer((req,res)=>{
 res.setHeader('content-type','text/html')
 res.end('<title>Fullscreen</title><video controls></video><script>document.onkeydown=e=>{if(e.key==="f")document.fullscreenElement?document.exitFullscreen():document.querySelector("video").requestFullscreen()}</script>')
})
server.listen(0,'127.0.0.1')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
app.once('browser-window-created',(_,win)=>{
 win.webContents.once('did-finish-load',async()=>{
 try{
 const run=s=>win.webContents.executeJavaScript(s)
 await delay(350)
 await run('$("skip").click()')
 await delay(200)
 const yt=process.argv.includes('--youtube')
 const url=yt?'https://www.youtube.com/watch?v=aqz-KE-bpKQ':'http://127.0.0.1:'+server.address().port
 await run('send("go","'+url+'")')
 await delay(yt?7000:750)
 const view=win.contentView.children[0],w=view.webContents
 const js=s=>w.executeJavaScript(s)
 console.log('loaded',w.getTitle(),new URL(w.getURL()).hostname)
 if(yt)console.log('player',await js('!!document.querySelector("#movie_player")'))
 w.debugger.attach()
 const key=async keyCode=>{
 win.focus()
 w.focus()
 await delay(100)

 if(keyCode==='Escape'){
  w.sendInputEvent({type:'keyDown',keyCode})
  w.sendInputEvent({type:'keyUp',keyCode})
 }else{
  const input={key:'f',code:'KeyF',windowsVirtualKeyCode:70}
  await w.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',...input})

  await w.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',...input})
 }
 await delay(900)
 console.log(keyCode,await js('!!document.fullscreenElement'),win.isFullScreen(),view.getBounds())
 }
 await key('F')
 assert(await js('!!document.fullscreenElement'))
 assert.equal(view.getBounds().y,0)
 assert(win.isFullScreen())
 await key('Escape')
 assert.equal(view.getBounds().y,88)
 assert(!win.isFullScreen())
 await key('F');await key('F')
 assert(!win.isFullScreen())
 assert.equal(view.getBounds().y,88)
 app.exit(0)
 }catch(e){console.error(e);app.exit(1)}
 })
})
require('../main')
setTimeout(()=>app.exit(2),25000)
