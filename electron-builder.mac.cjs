const {beforePack,win,nsis,extraResources,...shared}=require('./electron-builder.json')

module.exports={
 ...shared,
 directories:{...shared.directories,output:'dist/macos'},
 files:[...shared.files,'mac-menu.js'],
 extraResources:extraResources.filter(resource=>resource.to!=='TailUpdate.exe'),
 protocols:[{name:'Web',schemes:['http','https']},{name:'Tail site',schemes:['tail-site']}],
 fileAssociations:[{ext:['htm','html'],role:'Viewer',rank:'Alternate'}],
 mac:{
  target:'dir',
  identity:null,
  icon:'installer/fox.icns',
  category:'public.app-category.productivity',
  extendInfo:{
   NSCameraUsageDescription:'Tail запрашивает доступ к камере для видеосвязи на сайтах.',
   NSMicrophoneUsageDescription:'Tail запрашивает доступ к микрофону для голосовой связи на сайтах.',
   NSLocationUsageDescription:'Tail запрашивает местоположение для сайтов с вашего разрешения.'
  }
 }
}
