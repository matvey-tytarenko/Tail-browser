const {beforePack,win,nsis,extraResources,...shared}=require('./electron-builder.json')

module.exports={
 ...shared,
 toolsets:{appimage:'1.0.3'},
 files:[...shared.files,'linux-desktop.js','linux-release.js','installer/fox.png'],
 directories:{...shared.directories,output:'dist/linux'},
 extraResources:extraResources.filter(resource=>resource.to!=='TailUpdate.exe'),
 linux:{
  target:'AppImage',
  syncDesktopName:true,
  icon:'installer/fox.png',
  executableName:'tail-browser',
  artifactName:'Tail-${version}-${arch}.${ext}',
  category:'Network',
  mimeTypes:['text/html','x-scheme-handler/http','x-scheme-handler/https'],
  executableArgs:['--'],
  desktop:{entry:{Categories:'Network;WebBrowser;'}}
 }
}
