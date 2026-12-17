const {app,session,BrowserWindow}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
app.setPath('userData',fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tail-shield-')))
app.commandLine.appendSwitch('host-resolver-rules','MAP *.test 127.0.0.1, MAP ads.doubleclick.net 127.0.0.1')
app.commandLine.appendSwitch('no-proxy-server')
const root=process.argv.includes('--packed')?path.resolve(process.env.OUT||'dist/release125','win-unpacked/resources/app.asar'):path.resolve(__dirname,'..')
const shield=require(path.join(root,'shield'))
const requests=[]
const server=require('node:http').createServer((req,res)=>{
 requests.push(req.url)
 res.setHeader('Cache-Control','no-store')
 if(req.url==='/'){
  res.setHeader('content-type','text/html')
  return res.end('<body class="has-brand"><div class="b-content__main"><div class="b-player"><a href="#aHR0c">Ad</a></div></div><div class="ad-slot">Ad</div><iframe src="http://player.test:'+server.address().port+'/frame"></iframe></body>')
 }
 if(req.url==='/frame'){
  res.setHeader('content-type','text/html')
  return res.end('<script>window.ready=Promise.all(["/vast.xml?zone=1","/vmap.xml","/ads/preroll.mp4","/stream/main.m3u8?next=/vast.xml","/segments/movie-001.ts"].map(url=>fetch(url).catch(()=>null)))</script>')
 }
 res.end('ok')
}).listen(0,'127.0.0.1')
app.whenReady().then(async()=>{
 const s=session.fromPartition('shield-test')
 shield.setup(s)
 const win=new BrowserWindow({show:false,webPreferences:{session:s,sandbox:true}})
 const w=win.webContents
 const url='http://hdrezka.test:'+server.address().port+'/'
 w.on('dom-ready',()=>shield.cosmetic(w))
 async function visit(){
  requests.length=0
  await w.loadURL(url)
  await w.mainFrame.frames[0].executeJavaScript('window.ready.then(()=>true)')
  assert(requests.includes('/stream/main.m3u8?next=/vast.xml'))
  assert(requests.includes('/segments/movie-001.ts'))
 }
 await visit()
 console.log(requests,shield.settings(w))
 assert(!requests.some(r=>/^(\/vast|\/vmap|\/ads)/.test(r)))
 assert(await w.executeJavaScript('getComputedStyle(document.querySelector(".ad-slot")).display==="none"'))
 assert(await w.executeJavaScript('getComputedStyle(document.querySelector(".b-player a")).display==="none"'))
 assert(shield.popup(w,'https://ads.doubleclick.net/offer'))
 assert(!shield.popup(w,'https://accounts.google.com/'))
 shield.settings(w,'site','hdrezka.test')
 await visit()
 assert(requests.includes('/vast.xml?zone=1'))
 assert(!shield.popup(w,'https://ads.doubleclick.net/offer'))
 assert(await w.executeJavaScript('getComputedStyle(document.querySelector(".ad-slot")).display!=="none"'))
 shield.settings(w,'site','hdrezka.test')
 shield.settings(w,'global')
 await visit()
 assert(requests.includes('/ads/preroll.mp4'))
 console.log('Video requests, cosmetic rules, popups and exceptions OK')
 app.exit(0)
}).catch(e=>{console.error(e);app.exit(1)})
setTimeout(()=>app.exit(2),45000)
