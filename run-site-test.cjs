const fs=require('fs'),path=require('path'),http=require('http'),{spawn}=require('child_process')
const dir=fs.mkdtempSync(path.resolve('test-profile','site-'))
const server=http.createServer((req,res)=>{res.setHeader('content-type','text/html');res.end('<title>Test site</title><body>Tail</body>')})
server.listen(0,'127.0.0.1',async()=>{
 try{
 for(const mode of ['install','app','tab','tab','app','app','tab','remove']){
 const args=['site-test.js']
 if(mode==='app')args.push('--tail-site='+fs.readFileSync(dir+'/id','utf8'))
 const child=spawn(path.resolve('node_modules/electron/dist/electron.exe'),args,{stdio:'inherit',env:{...process.env,TAIL_MODE:mode,TAIL_TEST_DIR:dir,TAIL_TEST_URL:'http://127.0.0.1:'+server.address().port+'/'}})
 const code=await new Promise(r=>child.once('exit',r))
 if(code!==0)throw Error(mode+' failed '+code)
 }
 }finally{server.close()}
})
