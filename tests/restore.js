const {app}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-restore-')))
const server=require('node:http').createServer((req,res)=>res.end('<title>Restored</title>'))
server.listen(0,'127.0.0.1')
app.whenReady().then(async()=>{
 const url='http://127.0.0.1:'+server.address().port+'/two'
 const tabs=[{},{sleep:{title:'Test',url,index:1,entries:[{url:url.replace('two','one'),title:'One'},{url,title:'Test'}]}},{pending:url+'/three'}]
 await require('../upgrade').save(tabs,tabs[1])
 require('../main')
})
app.once('browser-window-created',(_,win)=>{
 win.webContents.once('did-finish-load',async()=>{
  try{
   await new Promise(resolve=>setTimeout(resolve,1500))
   const page=win.contentView.children[0].webContents
   assert.equal(page.getTitle(),'Restored')
   assert(page.navigationHistory.canGoBack())
   assert.equal(await win.webContents.executeJavaScript('document.querySelectorAll("#tabs button").length'),3)
   console.log('Restored active, blank and sleeping tabs with history')
   app.exit()
  }catch(e){console.error(e);app.exit(1)}
 })
})
setTimeout(()=>app.exit(2),15000)
