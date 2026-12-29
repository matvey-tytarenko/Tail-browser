const {app,session,BrowserWindow}=require('electron')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tail-upgrade-'))
app.setPath('userData',dir)
const upgrade=require('../upgrade')
const ext=require('../extensions')
app.whenReady().then(async()=>{
 try{
 const tabs=[{}, {sleep:{url:'https://example.org/',title:'test',entries:[{url:'https://example.org/'}],index:0}}, {pending:'file:///C:/test.html'}]
 await upgrade.save(tabs,tabs[1])
 const state=await upgrade.restore()
 assert.equal(state.index,1)
 assert.deepEqual(state.pages.map(x=>x?.url),[undefined,tabs[1].sleep.url,tabs[2].pending])
 assert(!await upgrade.restore())
 const bytes=Buffer.from('test payload')
 const digest='sha256:'+require('crypto').createHash('sha256').update(bytes).digest('hex')
 const asset={name:'Tail-Setup-x64.exe',size:bytes.length,digest}
 global.fetch=async url=>url.startsWith('https://api.')?{ok:true,json:async()=>({tag_name:'v2.0.0',assets:[asset]})}:{ok:true,url,body:[bytes]}
 const file=await upgrade.download('2.0.0',dir,()=>{})
 assert.deepEqual(fs.readFileSync(file),bytes)
 fs.unlinkSync(file)
 bytes[0]++
 await assert.rejects(upgrade.download('2.0.0',dir,()=>{}),/Checksum/)
 console.log('Snapshot and installer verification OK')
 const partition='persist:tail'
 const api=session.fromPartition(partition).extensions
 const folder=path.join(dir,'sample')
 fs.mkdirSync(folder)
 fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify({name:'Tail test',version:'1.0',manifest_version:3,content_scripts:[{matches:['http://127.0.0.1/*'],js:['test.js']}]}))
 fs.writeFileSync(path.join(folder,'test.js'),'document.title="Tail test"')
 const loaded=await api.loadExtension(folder)
 assert(api.getExtension(loaded.id))
 const server=require('http').createServer((req,res)=>res.end('<html><title>original</title></html>'))
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const win=new BrowserWindow({show:false,webPreferences:{partition}})
 await win.loadURL('http://127.0.0.1:'+server.address().port)
 await new Promise(r=>setTimeout(r,500))
 assert.equal(win.webContents.getTitle(),'Tail test')
 api.removeExtension(loaded.id)
 console.log('MV3 content script OK')
 app.exit()
 }catch(e){console.error(e);app.exit(1)}
})
