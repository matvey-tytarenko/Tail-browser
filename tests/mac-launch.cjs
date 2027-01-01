const {spawn,execFileSync}=require('node:child_process')
const {mkdtempSync}=require('node:fs')
const {tmpdir}=require('node:os')
const path=require('node:path')
const server=require('node:http').createServer((req,res)=>{
 res.end('<title>Tail smoke</title>')
 if(req.url==='/smoke'){
  console.log('Packaged Tail loaded the local test page on '+process.arch)
  process.exitCode=0
  server.close()
  child.kill()
 }
})
let child
process.exitCode=1
const timer=setTimeout(()=>{child?.kill();process.exit(1)},45000)
server.listen(0,'127.0.0.1',()=>{
 const binary=path.resolve('dist/macos',process.arch==='arm64'?'mac-arm64':'mac','Tail.app/Contents/MacOS/Tail')
 execFileSync('lipo',['-verify_arch',process.arch==='arm64'?'arm64':'x86_64',binary])
 child=spawn(binary,['--user-data-dir='+mkdtempSync(path.join(tmpdir(),'tail-mac-')),'--','http://127.0.0.1:'+server.address().port+'/smoke'],{stdio:'inherit'})
 child.on('exit',()=>{clearTimeout(timer);server.close()})
})
