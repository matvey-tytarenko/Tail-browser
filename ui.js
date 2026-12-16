const $=id=>document.getElementById(id),send=tail.send,db=localStorage
const engines=['https://www.google.com/search?q=','https://duckduckgo.com/?q=','https://www.bing.com/search?q=']
const links=JSON.parse(db.links||'null')||['YouTube','Discord','Twitch','GitHub'].map((n,i)=>[n,'https://'+n.toLowerCase()+(i===2?'.tv':'.com')])
const engine=$('engine'),choice=engine.cloneNode(true),dialog=document.querySelector('dialog')
choice.id='secondary';$('choice').append(choice)
function setEngine(i){db.engine=engine.selectedIndex=choice.selectedIndex=Number(i)}
setEngine(db.engine<engines.length?db.engine:0)
for(const el of [engine,choice])el.onchange=()=>setEngine(el.selectedIndex)
function site(s){
 try{const u=new URL(/^https?:\/\//i.test(s)?s:'https://'+s)
 if(u.hostname.includes('.')||u.hostname==='localhost'||u.hostname.startsWith('['))return u.href}catch{}
}
function navigate(s){
 s=s.trim()
 if(s)send('go',site(s)||engines[engine.selectedIndex]+encodeURIComponent(s))
}
$('search').onsubmit=e=>{e.preventDefault();navigate($('query').value);$('query').value=''}
const address=$('address')
address.onfocus=()=>address.select()
address.onkeydown=e=>{if(e.key==='Enter'){address.blur();navigate(address.value)}}
tail.address(()=>{address.focus();address.select()})
for(const el of document.querySelectorAll('[data-do]'))el.onclick=()=>send(el.dataset.do)
function button(label,fn,parent){
 const b=document.createElement('button');b.textContent=label;b.onclick=fn;$(parent).append(b);return b
}
let current,lastTabs=''
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
function motionEnabled(){return !reducedMotion.matches&&db.motion!=='off'}
function animateUI(element,frames,duration=210,delay=0){
 if(motionEnabled())element.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.2,.8,.25,1)'})
}
const tabNodes=new Map()
function renderTabs(tabs){
 const animate=motionEnabled()
 const old=new Map()
 const ids=new Set(tabs.map(t=>t.id))
 for(const [id,b] of tabNodes){
  if(animate)old.set(id,b.getBoundingClientRect())
  if(ids.has(id))continue
  tabNodes.delete(id)
  b.remove()
  if(animate){
   const r=old.get(id)
   const ghost=b.cloneNode(true)
   ghost.className='ghost'
   ghost.inert=true
   Object.assign(ghost.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})
   document.body.append(ghost)
   const exit=ghost.animate([{opacity:.9},{opacity:0,transform:'translateY(-13px) scale(.8)'}],{duration:145,easing:'ease-out'})
   exit.onfinish=exit.oncancel=()=>ghost.remove()
  }
 }
 for(const x of tabs){
  let b=tabNodes.get(x.id)
  if(!b){
   b=button('',()=>send('select',x.id),'tabs')
   const close=document.createElement('b')
   close.textContent='×';close.onclick=e=>{e.stopPropagation();send('close',x.id)}
   const icon=document.createElement('i')
   icon.className='tabIcon'
   icon.innerHTML='<svg aria-hidden="true" viewBox="0 0 64 64"><use href="#foxFace"/></svg><img alt="" hidden>'
   b.append(icon,document.createElement('span'),close)
   tabNodes.set(x.id,b)
  }
  const icon=b.firstChild,img=icon.lastChild
  img.hidden=!x.icon

  icon.firstChild.style.display=x.icon?'none':''
  if(x.icon&&img.src!==x.icon)img.src=x.icon
  icon.classList.toggle('home',!x.url&&!x.web&&!x.sleeping)
  b.children[1].textContent=b.title=(x.sleeping?'☾  ':'')+(x.error||x.title)
  b.classList.toggle('on',x.active)
 }
 tabNodes.get(current.id).scrollIntoView({block:'nearest',inline:'nearest'})
 if(!animate)return
 for(const [id,b] of tabNodes){
  const prev=old.get(id)
  if(!prev)animateUI(b,[{opacity:0,transform:'translateY(8px) scale(.88)'},{opacity:1,transform:'none'}])
  else if(old.size!==tabs.length){
   const dx=prev.left-b.getBoundingClientRect().left
   if(dx)animateUI(b,[{transform:'translateX('+dx+'px)'},{transform:'none'}],170)
  }
 }
}
$('timer').value=db.timer||'0'
$('timer').onchange=()=>{
 db.timer=$('timer').value
 send('timer',Number(db.timer))
}
$('timer').onchange()
$('sleepAll').onclick=()=>send('sleep')
$('light').checked=db.light==='true'
$('light').onchange=()=>{db.light=$('light').checked;theme(db.mode)}
tail.state(tabs=>{
 const t=tabs.find(x=>x.active)
 const first=!current
 if(current?.id!==t.id){dialog.close();address.blur()}
 current=t
 document.querySelector('main').hidden=t.web&&!dialog.open
 if(!t.web)window.scheduleArt?.()
 else if(!dialog.open)window.releaseArt?.()
 if(document.activeElement!==address)address.value=t.url
 address.title=t.error||t.url
 $('back').disabled=!t.back;$('forward').disabled=!t.forward
 $('reload').textContent=t.loading?'×':'↻'
 $('reload').onclick=()=>send(t.loading?'stop':'reload')
 const key=JSON.stringify(tabs.map(x=>[x.id,x.active,x.title,x.error,x.sleeping,x.icon]))
 if(lastTabs===key)return
 lastTabs=key
 $('sleepCount').textContent='Спящих вкладок — '+tabs.filter(x=>x.sleeping).length
 renderTabs(tabs)
 if(first||(!t.web&&!db.welcome&&!dialog.open))window.startWelcome?.()
})
function panel(save=false){
 if(!$('guide').hidden)db.welcome='done'
 $('guide').hidden=true
 $('library').hidden=true
 $('appPanel').hidden=true
 $('notice').textContent=''
 $('name').value=save&&current.web?current.title.slice(0,30):''
 $('url').value=save?current.url:''
 document.querySelector('main').hidden=false;window.scheduleArt?.()
 send('panel',true);dialog.show()
 animateUI(dialog,[{opacity:0,transform:'translateX(26px) scale(.98)'},{opacity:1,transform:'none'}],245)
 dialog.scrollTop=save?dialog.scrollHeight:0
}
$('custom').onclick=()=>panel()
$('save').onclick=()=>panel(true)
$('done').onclick=()=>dialog.close()
dialog.onclose=()=>{document.querySelector('main').hidden=!!current?.web;send('panel',false)}
function render(){
 db.links=JSON.stringify(links)
 $('links').replaceChildren();$('list').replaceChildren()
 links.forEach(([n,u],i)=>{
 button(n,()=>send('go',u),'links').title=u
 const row=document.createElement('div'),label=document.createElement('span'),del=document.createElement('button')
 label.textContent=n;label.title=u;del.textContent='×';del.onclick=()=>{links.splice(i,1);render()}
 row.append(label,del);$('list').append(row)
 })
 button('＋',()=>{panel();$('name').focus()},'links')
}
render()
$('edit').onsubmit=e=>{
 e.preventDefault()
 const u=site($('url').value.trim())
 if(!u||!$('name').value.trim()||links.length>=10){$('notice').textContent='Проверьте название и адрес. Максимум 10 ссылок.';return}
 links.push([$('name').value.trim(),u]);render();dialog.close()
}
function theme(mode){
 const changed=db.mode&&db.mode!==mode
 db.mode=mode;document.body.className=mode
 for(const m of ['anime','game'])$(m).className=m===mode?'on':''
 const light=db.light==='true'
 document.body.classList.toggle('light',light)
 document.querySelector('canvas').hidden=light||!!db.wall
 document.querySelector('main').style.backgroundImage=!light&&db.wall?'url('+db.wall+')':''
 window.draw?.()
 window.refreshStyle?.()
 if(changed){
  animateUI(document.querySelector('main'),[{opacity:.45,transform:'scale(1.025)'},{opacity:1,transform:'none'}],360)
  animateUI(document.querySelector('h1 .avatar'),[{transform:'rotate(-14deg) scale(.7)'},{transform:'none'}],350)
 }
}
for(const m of ['anime','game'])$(m).onclick=()=>theme(m)
theme(db.mode||'anime')
$('file').onchange=()=>{
 const file=$('file').files[0];if(!file)return
 const reader=new FileReader()
 reader.onload=()=>{try{db.wall=reader.result;theme(db.mode)}catch{$('notice').textContent='Выберите изображение до 3 МБ'}}
 reader.readAsDataURL(file)
}
$('reset').onclick=()=>{db.removeItem('wall');theme(db.mode)}
function clock(){document.querySelector('time').textContent=new Date().toLocaleString('ru',{weekday:'short',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}
clock();setInterval(clock,10000)



