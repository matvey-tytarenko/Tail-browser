const {dialog}=require('electron')
const {extname}=require('node:path')
const controls=/[\u0000-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/
const executable=new Set('dmg pkg mpkg app command appimage run elf deb rpm exe msi msp mst com scr pif cpl dll sys drv ocx appx appxbundle msix msixbundle appinstaller application reg inf jar hta chm gadget xll'.split(' '))
const scripts=new Set('bat cmd ps1 ps1xml psm1 psd1 vbs vbe js jse wsf wsh wsc sct sh py pyw'.split(' '))
const shortcuts=new Set(['desktop','lnk','url','scf','website','search-ms','library-ms'])
const macros=new Set(['docm','dotm','xlsm','xlam','xltm','pptm','ppam'])
const binaries=new Set(['application/x-msdownload','application/x-msdos-program','application/x-msi','application/x-ms-installer','application/vnd.microsoft.portable-executable','application/x-dosexec','application/x-ms-application'])
function reason(name,mime=''){
 if(controls.test(name))return 'В имени есть скрытые символы. Они могут маскировать расширение файла.'
 const clean=name.trimEnd().replace(/[. ]+$/,'').toLowerCase()
 const suffix=extname(clean),ext=suffix.slice(1)
 if(executable.has(ext)||scripts.has(ext)||shortcuts.has(ext)){
  if(/\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|mp[34]|zip|rar|avi|mkv)\s*$/.test(clean.slice(0,-suffix.length)))
   return 'Двойное расширение может скрывать тип файла. Настоящее расширение — '+suffix+'.'
  if(shortcuts.has(ext))return 'Этот ярлык может запустить программу или открыть другой адрес.'
  if(scripts.has(ext))return 'Этот сценарий может выполнять команды на компьютере.'
  return 'Файл '+suffix+' может запускать код или изменять настройки системы.'
 }
 if(macros.has(ext))return 'Этот документ может содержать макросы, выполняющие команды.'
 if(binaries.has(mime.split(';')[0].trim().toLowerCase()))return 'Сервер указал исполняемый тип файла, хотя имя выглядит иначе.'
 return ''
}
function warning(name,risk,action,source){
 const visible=name.replace(new RegExp(controls.source,'g'),'�')
 const label=visible.length>160?visible.slice(0,95)+'…'+visible.slice(-60):visible
 return {type:'warning',title:'Tail · Проверка файла',message:'Файл может быть опасен',
  detail:[label,source&&'Источник: '+source,risk,'Продолжайте, только если доверяете источнику и ожидали этот файл.'].filter(Boolean).join('\n\n'),
  buttons:['Отмена',action],cancelId:0,defaultId:0,noLink:true}
}
// will-download must be cancelled synchronously, before Electron opens Save As.
function check(event,item,owner){
 const name=item.getFilename()
 const risk=reason(name,item.getMimeType())
 if(!risk)return {risk}
 const url=URL.parse(item.getURL())
 const source=url&&['http:','https:'].includes(url.protocol)?url.host:''
 const options=warning(name,risk,'Всё равно скачать',source)
 const choice=owner&&!owner.isDestroyed()?dialog.showMessageBoxSync(owner,options):dialog.showMessageBoxSync(options)
 if(choice===1)return {risk}
 event.preventDefault()
 return null
}
async function signature(file){
 const handle=await require('node:fs/promises').open(file,'r')
 try{
  const header=Buffer.alloc(2)
  await handle.read(header,0,2,0)
  return header.toString('hex')==='4d5a'?'Начало файла похоже на исполняемую программу Windows. Расширение может вводить в заблуждение.':''
 }finally{await handle.close()}
}
module.exports={reason,warning,check,signature}
