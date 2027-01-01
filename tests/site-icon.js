const {app,shell,nativeImage}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tail-icons-'))
app.setPath('userData',dir)
app.setPath('desktop',dir)
const root=require('./app-root.cjs')
const sites=require(path.join(root,'site-apps'))
const server=require('node:http').createServer((req,res)=>{
 if(req.url==='/manifest.json')return res.end(JSON.stringify({icons:[{src:'/large.svg',sizes:'192x192'}]}))
 if(req.url.endsWith('.svg')){
  res.setHeader('content-type','image/svg+xml')
  return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192"><rect width="192" height="192" fill="'+(req.url==='/large.svg'?'red':'blue')+'"/></svg>')
 }
 res.setHeader('content-type','text/html')
 res.end('<title>Icon test</title><link rel="icon" href="/small.svg"><link rel="manifest" href="/manifest.json">')
}).listen(0,'127.0.0.1')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
app.once('browser-window-created',(_,win)=>{
 win.webContents.once('did-finish-load',async()=>{
  try{
   const url='http://127.0.0.1:'+server.address().port+'/'
   const run=s=>win.webContents.executeJavaScript(s)
   await delay(400)
   await run('$("skip").click()')
   await run('send("go","'+url+'")')
   for(let i=0;i<80&&win.contentView.children[0]?.webContents.getTitle()!=='Icon test';i++)await delay(100)
   const result=await run('tail.sites("install",{url:"'+url+'",name:"Icon test",icon:appIcon("X")})')
   assert(!result.error,result.error)
   const a=sites.list()[0]
   const shortcut=sites.shortcut(a)
   const linux=process.platform==='linux'
   if(linux)assert(fs.readFileSync(shortcut,'utf8').includes('--tail-site='+a.id))
   if(process.platform==='darwin')assert(fs.readFileSync(shortcut,'utf8').includes('tail-site://open/'+a.id))
   const image=process.platform!=='win32'?nativeImage.createFromPath(path.join(dir,'site-apps',a.id+'.png')):
    nativeImage.createFromBuffer(fs.readFileSync(shell.readShortcutLink(shortcut).icon).subarray(22))
   assert.equal(image.getSize().width,128)
   assert.deepEqual([...image.toBitmap().subarray(0,4)],[0,0,255,255])
   assert(a.icon?.startsWith('data:image/png'))
   console.log('Manifest icon: red 128px shortcut and app list OK')
   app.exit(0)
  }catch(e){console.error(e);app.exit(1)}
 })
})
require(path.join(root,'main'))
setTimeout(()=>app.exit(2),30000)
