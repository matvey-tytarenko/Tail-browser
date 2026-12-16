const {execFileSync}=require('node:child_process')
const path=require('node:path')
const fs=require('node:fs')
function build(){
 const root=path.resolve(__dirname,'..')
 fs.mkdirSync(path.join(root,'dist'),{recursive:true})
 const compiler=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
 execFileSync(compiler,['/nologo','/target:winexe','/optimize+','/codepage:65001','/win32icon:installer\\fox.ico','/out:dist\\TailUpdate.exe','installer\\TailUpdate.cs'],{cwd:root,windowsHide:true,stdio:'inherit'})
}
if(require.main===module)build()
module.exports=build
