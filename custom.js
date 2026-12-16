const palettes=[['#efaaff','#252338'],['#53ffdb','#192832'],['#ff557c','#301927'],['#ffbc69','#30251e'],['#80adff','#17233b'],['#bafe72','#1c2a22']]
const presets=['Хвост','Лис','Звезда']
const root=document.body
let prefs
function icon(index,color){
 const cv=document.createElement('canvas')
 cv.width=cv.height=128
 const ctx=cv.getContext('2d')
 ctx.scale(2,2)
 ctx.fillStyle='#131325'
 ctx.beginPath();ctx.roundRect(0,0,64,64,16);ctx.fill()
 function shape(data,fill){ctx.fillStyle=fill;ctx.fill(new Path2D(data))}
 if(index===0){
  document.querySelectorAll('#fox path').forEach((p,i)=>shape(p.getAttribute('d'),i?'white':color))
 }else if(index===1){
  shape('M7 8L24 19H40L57 8L54 37L32 56L10 37Z',color)
  shape('M10 31L26 37L32 48L38 37L54 31L50 42L32 57L14 42Z','#fff')
  shape('M17 26L27 30L26 33L20 32ZM47 26L37 30L38 33L44 32ZM27 46H37L32 51Z','#121326')
 }else{
  shape('M32 5Q35 29 59 32Q35 35 32 59Q29 35 5 32Q29 29 32 5',color)
  shape('M47 6L50 14L58 17L50 20L47 28L44 20L36 17L44 14Z','white')
 }
 return cv.toDataURL()
}
function ink(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16))
 return r*.299+g*.587+b*.114>147?'#090b16':'#fff'
}
function applyStyle(){
 const {accent,panelColor,radius,shade,opacity,buttons,font,avatar}=prefs
 const fg=ink(panelColor)
 for(const [key,value] of Object.entries({accent,panel:panelColor,fg,contrast:ink(accent),curve:radius+'px',shade:shade/100,density:opacity+'%',font}))
  root.style.setProperty('--'+key,value)
 $('controls').className=buttons
 for(const [id,selector] of Object.entries({logo:'h1',date:'time',shortcuts:'#links'}))
  document.querySelector(selector).hidden=!prefs[id]
 for(const id of Object.keys(prefs)){
  const input=$(id)
  if(!input)continue
  if(input.type==='checkbox')input.checked=prefs[id]
  else input.value=prefs[id]
 }
 const icons=presets.map((_,i)=>icon(i,accent))
 const src=avatar===3&&prefs.photo?prefs.photo:icons[avatar]||icons[0]
 if($('profile').firstChild.src!==src){
  document.querySelectorAll('.avatar').forEach(img=>img.src=src)
  send('icon',src)
 }
 Array.from($('avatars').children).forEach((b,i)=>{
  b.hidden=i===3&&!prefs.photo
  b.firstChild.src=icons[i]||prefs.photo||icons[0]
  b.classList.toggle('on',i===avatar)
 })
}
function update(values){
 const next={...prefs,...values}
 try{db['style-'+db.mode]=JSON.stringify(next)}
 catch{$('imageError').textContent='Мало места. Попробуйте уменьшить размер обоев.';return}
 prefs=next;applyStyle()
}
window.refreshStyle=()=>{
 const [accent,panelColor]=palettes[db.mode==='game'?1:0]
 prefs={accent,panelColor,radius:db.mode==='game'?5:15,shade:0,opacity:88,buttons:'angles',avatar:1,font:'Segoe UI',logo:true,date:true,shortcuts:true,...JSON.parse(db['style-'+db.mode]||'{}')}
 applyStyle()
}
for(const [accent,panelColor] of palettes){
 const b=button('',()=>update({accent,panelColor}),'swatches')
 b.style.background=accent;b.title=accent
}
for(const [i,title] of [...presets,'Свой'].entries()){
 const b=button('',()=>update({avatar:i}),'avatars')
 b.title=title;b.append(new Image())
}
for(const id of ['accent','panelColor','radius','shade','opacity','buttons','font','date','logo','shortcuts']){
 const input=$(id)
 input.oninput=()=>update({[id]:input.type==='checkbox'?input.checked:input.value})
}
$('upload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 e.target.value='';$('imageError').textContent=''
 try{
  const bitmap=await createImageBitmap(file)
  const size=Math.min(bitmap.width,bitmap.height)
  const cv=document.createElement('canvas');cv.width=cv.height=128
  cv.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,128,128)
  bitmap.close();update({avatar:3,photo:cv.toDataURL()})
 }catch{$('imageError').textContent='Не удалось прочитать изображение'}
}
$('defaults').onclick=()=>{db.removeItem('style-'+db.mode);refreshStyle()}
$('profile').onclick=()=>{panel();$('identity').scrollIntoView({block:'center'})}
tail.maximized(flag=>{
 $('maximize').title=flag?'Восстановить':'Развернуть'
 $('maximize').querySelector('path').setAttribute('d',flag?'M4 13h8V5m8 6h-8v8':'M4 13V5h8m8 6v8h-8')
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')dialog.close()})
document.addEventListener('pointerdown',e=>{
 if(dialog.open&&!dialog.contains(e.target)&&!e.target.closest('#controls,#menu,#profile,#custom,#save'))dialog.close()
})
refreshStyle()
