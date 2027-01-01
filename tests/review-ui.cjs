const {app,BrowserWindow}=require('electron')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'tail-site-')))
let sent,extra=[]
const server=require('node:http').createServer(async(req,res)=>{
 if(req.url==='/api/latest?platform=linux')return res.end(JSON.stringify({version:'1.2.12',tag:'linux-1.2.12',file:'Tail-1.2.12-x86_64.AppImage'}))
 if(req.url==='/api/latest')return res.end(JSON.stringify({version:'1.2.11',files:['Tail-Setup-x64.exe','Tail-Windows-x64.zip','Tail-1.2.11-x86_64.AppImage','Tail-1.2.11-arm64.dmg']}))
 if(req.url.startsWith('/api/')){
  res.setHeader('content-type','application/json')
  if(req.method==='POST'){let s='';for await(const chunk of req)s+=chunk;sent=JSON.parse(s)}
  return res.end(JSON.stringify({enabled:true,reviews:[...extra,{id:"first",...sent,date:new Date()}]}))
 }
 const file=path.basename(req.url)||'index.html'
 if(!/^[a-z0-9.-]+$/.test(file)||!fs.existsSync('web/'+file))return res.writeHead(404).end()
 res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'")
 res.setHeader('content-type',({js:'application/javascript',css:'text/css',html:'text/html',png:'image/png'})[file.split('.').pop()]+'; charset=utf-8')
 const data=fs.readFileSync('web/'+file)
 res.end(file==='review.js'?data.toString().replace('remaining=60000','remaining=120'):data)
}).listen(0,'127.0.0.1')
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:375,height:760,webPreferences:{backgroundThrottling:false}})
 const run=s=>win.webContents.executeJavaScript(s)
 const visit=async(file='index.html')=>{
  await win.loadURL('http://127.0.0.1:'+server.address().port+'/'+file)
  await new Promise(r=>setTimeout(r,550))
 }
 await visit()
 assert(await run('!review.hidden && review.getBoundingClientRect().right<=innerWidth'))
 for(const width of [375,1280]){
  win.setSize(width,760)
  await run('document.querySelector("#installButton").click()')
  await new Promise(r=>setTimeout(r,400))
  assert(await run(`document.querySelector("#downloads:modal")!==null && document.querySelectorAll("#downloads a").length===5`))
  assert(await run(`document.querySelector("#downloads").scrollWidth<=document.querySelector("#downloads").clientWidth`))
  assert(await run(`document.querySelector("#downloads a").href.endsWith('/Tail-Setup-x64.exe')`))
  assert(await run(`document.getElementById('linuxDownload').href.endsWith('/linux-1.2.12/Tail-1.2.12-x86_64.AppImage')`))
  assert(await run(`document.querySelector('[data-mac="arm64"]').href.endsWith('/v1.2.11/Tail-1.2.11-arm64.dmg')`))
  assert(await run(`document.querySelector('[data-mac="x64"]').href.endsWith('/v1.2.10/Tail-1.2.10-x64.dmg')`))
  assert(await run(`(()=>{
   const box=document.querySelector('#downloads').getBoundingClientRect()
   return Math.abs(box.left+box.right-innerWidth)<2 && Math.abs(box.top+box.bottom-innerHeight)<2
  })()`))
  if(width===375)await run('document.querySelector("#closeDownloads").click()')
  else win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'})
  await new Promise(r=>setTimeout(r,150))
  assert(await run(`!document.querySelector("#downloads").open && document.activeElement.id==="installButton"`))
 }
 win.setSize(375,760)
 await run('declineReview.click()')
 await visit()
 assert(await run('review.hidden && !reviewLink.hidden'))
 await run('reviewLink.click(); document.querySelectorAll(".stars input")[4].click(); reviewText.value="<b>Test</b>";reviewForm.requestSubmit()')
 await new Promise(r=>setTimeout(r,300))
 assert.equal(sent.rating,5)
 assert(await run('reviewForm.hidden'))
 await visit('admin.html')
 await run('document.querySelector("#key").value="demo";login.requestSubmit()')
 await new Promise(r=>setTimeout(r,300))
 assert(await run('items.innerText.includes("<b>Test</b>") && !items.querySelector("b")'))
 await run(`window.notices=[];window.Notification=class {
  static permission='granted'
  static async requestPermission(){return 'granted'}
  constructor(title,options){notices.push(options.body)}
  close(){}
 };document.getElementById('alerts').click()`)
 extra=[{id:'second',date:Date.now(),rating:4,text:'secret comment'}]
 await run('load(false,true)')
 await run('load(false,true)')
 assert.equal(await run('notices.length'),1)
 assert.equal(await run('notices[0].includes("secret comment")'),false)
 assert.equal(await run('items.childElementCount'),2)
 await run('document.querySelector("#exit").click()')
 assert(await run('!enabled && !token'))
 assert(await run('inbox.hidden && !items.childElementCount'))
 console.log('Mobile review, dismissal, submission, admin, alerts and logout OK')
 app.exit(0)
}).catch(e=>{console.error(e);app.exit(1)})
setTimeout(()=>app.exit(2),20000)
