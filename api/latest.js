const endpoint='https://api.github.com/repos/matvey-tytarenko/Tail-browser/releases/latest'
module.exports=async function latest(req,res){
 if(!['GET','HEAD'].includes(req.method))return res.status(405).end()
 try{
  const linux=req.query?.platform==='linux'
  const response=await fetch(linux?endpoint.replace('/latest','?per_page=100'):endpoint,{headers:{'User-Agent':'Tail-release-service',Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(6500)})
  if(!response.ok)throw Error('GitHub unavailable')
  const release=await response.json()
  if(linux){
   const image=require('../linux-release')(release)
   if(!image)throw Error('Missing AppImage')
   res.setHeader('Cache-Control','public, max-age=60, s-maxage=120')
   return res.status(200).json(image)
  }
  if(release.draft||release.prerelease||!/^v\d+\.\d+\.\d+$/.test(release.tag_name))throw Error('Invalid release')
  const version=release.tag_name.slice(1)
  const supported=['Tail-Setup-x64.exe','Tail-Windows-x64.zip','Start-Tail.bat',
   `Tail-${version}-x86_64.AppImage`,`Tail-${version}-arm64.dmg`,`Tail-${version}-x64.dmg`]
  const files=release.assets.filter(a=>a.state==='uploaded'&&supported.includes(a.name)).map(a=>a.name)
  if(!files.includes('Tail-Setup-x64.exe'))throw Error('Installer missing')
  res.setHeader('Cache-Control','public, max-age=60, s-maxage=300, stale-while-revalidate=300')
  return res.status(200).json({version,files})
 }catch{
  res.setHeader('Cache-Control','no-store')
  return res.status(503).json({error:'Release unavailable'})
 }
}
