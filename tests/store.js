const {app}=require('electron')
const {fetchPackage,unpack}=require('../extensions')
const fs=require('fs'),path=require('path')
const dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'tail-store-'))
app.setPath('userData',dir)
app.whenReady().then(async()=>{
 try{
 const pack=await fetchPackage('aapbdbdomjkkjkaonfhkkikfgjllcleb')
 const m=await unpack(pack,dir)
 console.log('Verified',m.name,m.version)
 app.exit()
 }catch(e){console.error(e);app.exit(1)}
})
