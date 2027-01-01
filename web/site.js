const shot=document.querySelector('#shot')
const buttons=document.querySelectorAll('[data-theme]')
const screenBox=shot.parentElement
const sky=document.querySelector('.sky')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let transition
const game=new Image()
game.src='game.png'

function chooseTheme(button){
 const theme=button.dataset.theme
 if(button.getAttribute('aria-pressed')==='true')return
 document.querySelector('.intro')?.remove()
 transition?.cancel()
 if(!reduced.matches){
  const old=shot.cloneNode()
  old.removeAttribute('id')
  old.alt=''
  old.className='previous'
  screenBox.append(old)
  transition=old.animate([
   {clipPath:'inset(0 0 0 0)',opacity:1},
   {clipPath:'inset(0 0 0 100%)',opacity:.25}
  ],{duration:570,easing:'cubic-bezier(.22,.74,.2,1)'})
  transition.onfinish=transition.oncancel=()=>old.remove()
 }
 document.body.dataset.mode=theme
 shot.src=theme+'.png'
 shot.alt=theme==='anime'?'Tail с темой Аниме. Сакура и луна над горами':'Tail с темой Геймер. Неоновый город и бирюзовое солнце'
 for(const item of buttons)item.setAttribute('aria-pressed',String(item===button))
}
for(const button of buttons)button.onclick=()=>chooseTheme(button)

// The small particles only run while the preview is on screen.
for(let n=0;n<19;n++){
 const spark=document.createElement('span')
 spark.style.left=(3+n*37%94)+'%'
 spark.style.top=(5+n*53%88)+'%'
 spark.style.animationDelay=-(n*1.7%6)+'s'
 spark.style.animationDuration=(4+n%5)+'s'
 sky.append(spark)
}
if('IntersectionObserver' in window){
 new IntersectionObserver(([entry])=>sky.classList.toggle('paused',!entry.isIntersecting)).observe(sky)
}
const frame=document.querySelector('.frame')
frame.addEventListener('pointermove',event=>{
 if(reduced.matches||event.pointerType!=='mouse')return
 const rect=frame.getBoundingClientRect()
 const x=(event.clientX-rect.left)/rect.width-.5
 const y=(event.clientY-rect.top)/rect.height-.5
 frame.style.transform='perspective(1200px) rotateX('+(-y*6)+'deg) rotateY('+(x*8)+'deg)'
})
frame.onpointerleave=()=>frame.style.transform=''
reduced.onchange=()=>{frame.style.transform='';transition?.cancel()}
fetch('/api/latest?platform=linux',{signal:AbortSignal.timeout(9000)})
 .then(response=>response.ok?response.json():null)
 .then(release=>{
  if(!release||!/^\d+\.\d+\.\d+$/.test(release.version))return
  const {version,tag,file}=release
  if(!['v'+version,'linux-'+version].includes(tag)||file!==`Tail-${version}-x86_64.AppImage`)return
  const linux=document.getElementById('linuxDownload')
  linux.download=file
  linux.href=`https://github.com/matvey-tytarenko/Tail-browser/releases/download/${tag}/${file}`
  linux.querySelector('small').textContent=`x86_64 · AppImage · ${version}`
  document.getElementById('linuxCommand').textContent='APPIMAGE_EXTRACT_AND_RUN=1 ./'+file
 }).catch(()=>{})
fetch('/api/latest',{signal:AbortSignal.timeout(9000)})
 .then(response=>response.ok?response.json():null)
 .then(release=>{
  if(!release||!/^\d+\.\d+\.\d+$/.test(release.version))return
  for(const link of document.querySelectorAll('a[data-mac]')){
   const file=`Tail-${release.version}-${link.dataset.mac}.dmg`
   if(!release.files.includes(file))continue
   link.download=file
   link.href=`https://github.com/matvey-tytarenko/Tail-browser/releases/download/v${release.version}/${file}`
  }
  for(const link of document.querySelectorAll('a[download]:not(#linuxDownload):not([data-mac])')){
   if(!release.files.includes(link.download)){
    link.removeAttribute('download')
    link.href='https://github.com/matvey-tytarenko/Tail-browser/releases/latest'
    link.textContent='Посмотреть файлы релиза'
   }
  }
 }).catch(()=>{})

const downloads=document.getElementById('downloads')
const installButton=document.getElementById('installButton')
installButton.onclick=()=>{
 installButton.focus({preventScroll:true})
 downloads.showModal()
}
document.getElementById('closeDownloads').onclick=()=>downloads.close()
downloads.onclick=event=>{
 if(event.target.closest('a'))downloads.close()
 if(event.target!==downloads)return
 const box=downloads.getBoundingClientRect()
 if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)downloads.close()
}
