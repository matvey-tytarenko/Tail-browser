const {app,clipboard}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-menu-')))
const server=require('http').createServer((req,res)=>{
 res.setHeader('content-type','text/html')
 res.end('<title>Menu test</title><style>body{margin:0}#sample{height:100vh;background:#203044}</style><div id="sample"></div><script>document.getElementById("sample").className="dynamic"</script>')
})
server.listen(0,'127.0.0.1')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
app.once('browser-window-created',(_,win)=>{
 win.setSize(810,600)
 win.webContents.once('did-finish-load',async()=>{
  try{
   const url='http://127.0.0.1:'+server.address().port+'/'
   const run=s=>win.webContents.executeJavaScript(s)
   await wait(400)
   await run('$("skip").click()')
   await wait(250)
   await run('send("go","'+url+'")')
   await wait(600)
   const tab=win.contentView.children[0],w=tab.webContents
   const mouse=(x,y,button)=>{for(const type of ['mouseDown','mouseUp'])w.sendInputEvent({type,x,y,button,clickCount:1})}
   async function menu(){
    win.focus()
    w.focus()
    await wait(100)
    mouse(780,480,'right')
    for(let i=0;i<40;i++){
     await wait(80)
     const view=win.contentView.children[1]
     if(view?.getVisible()){
      const bounds=view.getBounds()
      assert(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=win.getContentSize()[0]&&bounds.y+bounds.height<=win.getContentSize()[1])
      await wait(180)
      return view.webContents
     }
    }
    throw Error('Menu missing')
   }
   let m=await menu()
   assert(await m.executeJavaScript('document.querySelector("#back").disabled'))
   console.log(await m.executeJavaScript('document.body.innerText'))
   if(process.argv.includes('--preview'))fs.writeFileSync('dist/page-menu.png',(await m.capturePage()).resize({width:330}).toPNG())
   await m.executeJavaScript('document.dispatchEvent(new Event("noop"));window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))').catch(()=>{})
   await wait(250)
   assert.equal(win.contentView.children.length,1)
   m=await menu()
   mouse(80,80,'left')
   await wait(300)
   assert.equal(win.contentView.children.length,1,'outside click')
   m=await menu()
   // Intercept the write so this test never changes the user's clipboard.
   let selector
   const original=clipboard.writeText
   clipboard.writeText=value=>{selector=value}
   const choose=async id=>{await m.executeJavaScript('document.getElementById("'+id+'").click()').catch(()=>{});await wait(600)}
   await choose('selector')
   clipboard.writeText=original
   assert.equal(selector,'#sample')
   m=await menu()
   await choose('source')
   const source=win.contentView.children[1].webContents
   console.log('Source',source.getURL(),await source.executeJavaScript('document.body.innerText.slice(0,100)'))
   assert((await source.executeJavaScript('document.body.innerText')).includes('<div id="sample">'))
   await run('send("close")')
   await wait(300)
   m=await menu()
   await choose('inspect')
   await wait(1000)
   assert(w.isDevToolsOpened())
   w.closeDevTools()
   console.log('Right click, placement, escape, selector, source and inspector OK')
   app.exit()
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(process.argv.includes('--packed')?'../dist/release124/win-unpacked/resources/app.asar/main.js':'../main')
setTimeout(()=>app.exit(2),30000)
