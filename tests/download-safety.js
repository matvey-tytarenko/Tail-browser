const {app,session,dialog,shell}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tail-warnings-'))
app.setPath('userData',dir)
const root=process.argv.includes('--packed')?path.resolve(process.env.OUT||'dist/release125','win-unpacked/resources/app.asar'):path.resolve(__dirname,'..')
const safety=require(path.join(root,'download-safety'))
const server=require('node:http').createServer((req,res)=>{
 res.setHeader('Content-Disposition','attachment; filename=demo.pdf.exe')
 res.end('inert test data')
}).listen(0,'127.0.0.1')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function until(fn){
 for(let i=0;i<120;i++){if(await fn())return;await delay(80)}
 throw Error(String(fn))
}
app.once('browser-window-created',(_,win)=>{
 win.webContents.once('did-finish-load',async()=>{
  try{
   for(const name of ['file.PS1','note.docm','image.jpg.exe','note.lnk','file\u202etxt'])assert(safety.reason(name))
   assert(!safety.reason('photo.jpg','application/octet-stream'))
   assert(safety.reason('note.txt','application/x-msdownload'))
   const hidden=path.join(dir,'note.txt')
   fs.writeFileSync(hidden,'MZ test fixture')
   assert(await safety.signature(hidden))
   const run=s=>win.webContents.executeJavaScript(s)
   await delay(450)
   await run('$("skip").click()')
   const url='http://127.0.0.1:'+server.address().port+'/file?private=1'
   let choice=0,opens=0
   const prompts=[]
   dialog.showMessageBoxSync=(_,opts)=>{prompts.push(opts);return choice}
   dialog.showMessageBox=async(_,opts)=>{prompts.push(opts);return {response:choice}}
   shell.openPath=async()=>{opens++;return ''}
   const normal=session.fromPartition('persist:tail')
   const dest=path.join(dir,'demo.pdf.exe')
   normal.prependListener('will-download',(_,item)=>item.setSavePath(dest))
   normal.downloadURL(url)
   await until(()=>prompts.length===1)
   assert.equal(prompts[0].defaultId,0)
   assert(!prompts[0].detail.includes('private=1'))
   assert(!fs.existsSync(dest))
   assert.equal((await run('tail.records("downloads")')).length,0)
   choice=1
   normal.downloadURL(url)
   await until(async()=>!!(await run('tail.records("downloads")'))[0]?.available)
   await run('send("downloads")')
   await until(()=>run('!!document.querySelector(".downloadWarning")'))
   assert(await run('$("downloadFox").hasAttribute("data-risk")'))
   const click=()=>run('document.querySelector("[data-file-action=open]").click()')
   choice=0
   await click()
   await until(()=>prompts.length===3)
   assert.equal(opens,0)
   await until(()=>run('!!document.querySelector("[data-file-action=open]:enabled")'))
   choice=1
   await click()
   await until(()=>opens===1)
   choice=0
   const privateWin=require(path.join(root,'private')).open()
   const privateSession=privateWin.webContents.session
   const privateDest=path.join(dir,'private.exe')
   privateSession.prependListener('will-download',(_,item)=>item.setSavePath(privateDest))
   privateSession.downloadURL(url)
   await until(()=>prompts.length===5)
   assert(!fs.existsSync(privateDest))
   console.log('Normal and private warnings, cancellation, UI and open confirmation OK')
   app.exit(0)
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(path.join(root,'main'))
setTimeout(()=>app.exit(2),50000)
