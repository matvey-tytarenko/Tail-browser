// Both dedicated Linux releases and multi-platform releases can ship AppImages.
module.exports=function linuxRelease(releases){
 let best
 for(const release of releases){
  const tag=release.tag_name
  const version=/^(?:linux-|v)(\d{1,8}\.\d{1,8}\.\d{1,8})$/.exec(tag)?.[1]
  if(!version||release.draft||release.prerelease)continue
  const file='Tail-'+version+'-x86_64.AppImage'
  if(!release.assets?.some(a=>a.name===file&&a.state==='uploaded'&&a.size>0))continue
  if(!best||version.localeCompare(best.version,'en',{numeric:true})>0)best={version,tag,file}
 }
 return best
}
