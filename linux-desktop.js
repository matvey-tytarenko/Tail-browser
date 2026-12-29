const {app}=require('electron')
const path=require('node:path')
const fs=require('node:fs')

function entry(name,icon,args){
 const executable=app.isPackaged?(process.env.APPIMAGE||process.execPath):process.execPath
 const paths=app.isPackaged?[executable]:[executable,app.getAppPath()]
 if([...paths,icon].some(p=>/[\r\n]/.test(p)))throw Error('Недопустимый путь')
 const escape=value=>value.replaceAll('\\','\\\\')
 const command=paths.map(p=>'"'+escape(p.replace(/["`$\\]/g,'\\$&').replaceAll('%','%%'))+'"').join(' ')
 return [
  '[Desktop Entry]','Type=Application','Categories=Network;WebBrowser;',
  'Name='+escape(name.replace(/[\x00-\x1f]/g,' ')),
  'Icon='+escape(icon),'Exec='+command+' '+args,
  'X-Tail-Managed=true',''
 ].join('\n')
}
function register(){
 const dir=path.join(process.env.XDG_DATA_HOME||path.join(app.getPath('home'),'.local/share'),'applications')
 fs.mkdirSync(dir,{recursive:true})
 const file=path.join(dir,'tail-browser-local.desktop')
 const contents=entry('Tail','web-browser','-- %u')+'MimeType=text/html;x-scheme-handler/http;x-scheme-handler/https;\n'
 if(fs.existsSync(file)){
  if(!fs.readFileSync(file,'utf8').includes('\nX-Tail-Managed=true\n'))throw Error('Ярлык уже существует')
  fs.unlinkSync(file)
 }
 fs.writeFileSync(file,contents,{flag:'wx'})
 return path.basename(file)
}
module.exports={entry,register}
