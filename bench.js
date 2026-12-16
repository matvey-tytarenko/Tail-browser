const {app}=require('electron')
const path=require('path')
app.setPath('userData',path.join(__dirname,'perf-profile'))
const server=require('http').createServer((req,res)=>{
 res.setHeader('Content-Type','text/html')
 res.end('<title>Test '+req.url+'</title><body>Local benchmark<script>window.buffer=new Uint8Array(16*1024*1024).fill(42)</script>')
}).listen(0,'127.0.0.1')
const delay=ms=>new Promise(r=>setTimeout(r,ms))
function memory(){
 const metrics=app.getAppMetrics()
 return Math.round(metrics.reduce((n,m)=>n+m.memory.privateBytes,0)/1024)
}
app.once('browser-window-created',(_,win)=>{
 const run=s=>win.webContents.executeJavaScript(s)
 win.webContents.once('did-finish-load',async()=>{
 try{
 const ready=await run('new Promise(resolve=>{function check(){if(document.querySelector("#tabs button") && document.querySelector("#address").onkeydown)resolve(true);else setTimeout(check,5)}check()})')
 console.log('interactive ms',Math.round(process.uptime()*1000),ready)
 if(!ready)throw Error('Missing controls')
 await delay(600)
 console.log('private MiB start',memory())
 const base='http://127.0.0.1:'+server.address().port
 for(let i=0;i<6;i++){
 await run((i?'send("new");':'')+'send("go","'+base+'/'+i+'")')
 await delay(360)
 }
 await delay(900)
 console.log('six tabs',memory(),win.contentView.children.length)
 if(await run('!!document.getElementById("sleepAll")')){
 await run('$("sleepAll").click()')
 await delay(1400)
 console.log('after sleep',memory(),win.contentView.children.length)
 if(win.contentView.children.length!==1)throw Error('sleep failed')
 await run('send("select",1)')
 await delay(900)
 console.log('wake',win.contentView.children.at(-1).webContents.getTitle())
 }
 app.exit(0)
 }catch(e){console.error(e);app.exit(1)}
 })
})
require(process.argv.includes('--baseline')?'./perf-profile/baseline/main':'./main')
setTimeout(()=>app.exit(2),20000)

