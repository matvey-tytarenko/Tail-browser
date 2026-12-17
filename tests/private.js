const {app,session}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tail-private-'))
app.setPath('userData',dir)
const root=process.argv.includes('--packed')?path.resolve(process.env.OUT||'dist/release125','win-unpacked/resources/app.asar'):path.resolve(__dirname,'..')
const server=require('node:http').createServer((req,res)=>{
 if(req.url==='/download')res.setHeader('Content-Disposition','attachment; filename=test.txt')
 res.end('<title>private test</title>')
}).listen(0,'127.0.0.1')
async function until(fn){
 for(let i=0;i<120;i++){if(await fn())return;await new Promise(r=>setTimeout(r,80))}
 throw Error(String(fn))
}
app.on('window-all-closed',()=>{})
app.whenReady().then(async()=>{
 const url='http://127.0.0.1:'+server.address().port+'/'
 const normal=session.fromPartition('persist:tail')
 await normal.cookies.set({url,name:'normal',value:'only'})
 const open=require(path.join(root,'private')).open
 const win=open(),s=win.webContents.session
 const run=script=>win.webContents.executeJavaScript(script)
 assert(!s.isPersistent())
 await until(()=>run('!!document.querySelector("nav .on")'))
 const go=()=>run('document.querySelector("input").value="'+url+'";document.querySelector("form").requestSubmit()')
 await go()
 await until(()=>win.contentView.children[0]?.webContents.getTitle()==='private test')
 const page=win.contentView.children[0].webContents
 assert.equal(await page.executeJavaScript('document.cookie'),'')
 await page.executeJavaScript('document.cookie="private=yes";localStorage.flag="private"')
 assert.equal((await normal.cookies.get({name:'private'})).length,0)
 await run('privateTail.send("new")')
 await until(()=>run('document.querySelectorAll("nav div").length===2'))
 await go()
 await until(()=>win.contentView.children[1]?.webContents.getTitle()==='private test')
 assert.equal(await win.contentView.children[1].webContents.executeJavaScript('localStorage.flag'),'private')
 const download=new Promise(resolve=>s.once('will-download',(_,item)=>{
  item.setSavePath(path.join(dir,'test.txt'))
  item.once('done',(_,state)=>resolve(state))
 }))
 page.downloadURL(url+'download')
 assert.equal(await download,'completed')
 win.close()
 await until(()=>win.isDestroyed())
 await until(async()=>!(await s.cookies.get({})).length)
 const next=open()
 assert.notEqual(next.webContents.session,s)
 assert.equal((await next.webContents.session.cookies.get({})).length,0)
 assert(fs.existsSync(path.join(dir,'test.txt')))
 for(const type of ['downloads','history'])assert(!fs.existsSync(path.join(dir,type+'.json')))
 console.log('Private tabs, isolation, cookies, downloads and cleanup OK')
 app.exit(0)
}).catch(e=>{console.error(e);app.exit(1)})
setTimeout(()=>app.exit(2),45000)
