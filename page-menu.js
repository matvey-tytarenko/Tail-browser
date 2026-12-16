const {WebContentsView,clipboard}=require('electron')
const path=require('node:path')
let current
function close(){
 current?.()
}
function selectorAt(x,y){
 let el=document.elementFromPoint(x,y)
 const parts=[]
 while(el){
  if(el.id){
   const id='#'+CSS.escape(el.id)
   if(document.querySelectorAll(id).length===1){parts.unshift(id);break}
  }
  let part=CSS.escape(el.localName)
  const siblings=el.parentElement?.children
  if(siblings&&siblings.length>1)part+=':nth-child('+([...siblings].indexOf(el)+1)+')'
  parts.unshift(part)
  el=el.parentElement
 }
 return parts.join(' > ')
}
function theme(){
 const style=getComputedStyle(document.body)
 const value=key=>style.getPropertyValue('--'+key).trim()
 return {accent:value('accent'),panel:value('panel'),fg:value('fg'),radius:Math.max(6,Math.min(22,parseInt(value('curve'))||12)),motion:motionEnabled()}
}
function attach(win,tab,actions){
 const w=tab.w
 function act(id,p){
  if(w.isDestroyed()||!actions.active())return
  const history=w.navigationHistory
  switch(id){
   case 'back':if(history.canGoBack())history.goBack();break
   case 'forward':if(history.canGoForward())history.goForward();break
   case 'reload':w.reload();break
   case 'hard':w.reloadIgnoringCache();break
   case 'copy':clipboard.writeText(w.getURL());break
   case 'print':w.print();break
   case 'translate':actions.translate();break
   case 'tools':if(w.isDevToolsOpened())w.closeDevTools();else w.openDevTools({mode:'right'});break
   case 'inspect':w.inspectElement(p.x,p.y);break
   case 'source':if(/^https?:\/\//i.test(w.getURL()))actions.source(w.getURL());break
   case 'selector':{
    const z=w.getZoomFactor()
    const code='('+selectorAt.toString()+')('+p.x/z+','+p.y/z+')'
    w.executeJavaScriptInIsolatedWorld(1003,[{code}]).then(text=>{
     if(text&&actions.active())clipboard.writeText(text)
    }).catch(()=>{})
   }
  }
 }
 w.on('before-input-event',(e,k)=>{
  if(k.type!=='keyDown'||k.alt||k.meta||!actions.active())return
  const id=k.code==='F12'?'tools':k.control?(k.shift?{KeyR:'hard',KeyI:'tools'}:{KeyU:'source',KeyP:'print'})[k.code]:null
  if(!id)return
  e.preventDefault()
  if(!k.isAutoRepeat){close();act(id)}
 })
 return function show(p){
  close()
  if(!actions.active())return
  const view=new WebContentsView({webPreferences:{preload:path.join(__dirname,'page-menu-preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false,partition:'tail-page-menu'}})
  const contents=view.webContents
  const outside=(_,event)=>{
   if(event.type==='mouseDown'||event.type==='mouseWheel')setImmediate(dismiss)
  }
  const dismiss=()=>{
   if(current!==dismiss)return
   current=null
   w.removeListener('before-mouse-event',outside)
   win.webContents.removeListener('before-mouse-event',outside)
   for(const [emitter,event] of listeners)emitter.removeListener(event,dismiss)
   if(!win.isDestroyed())win.contentView.removeChildView(view)
   if(!contents.isDestroyed())contents.close({waitForBeforeUnload:false})
  }
  current=dismiss
  w.on('before-mouse-event',outside)
  win.webContents.on('before-mouse-event',outside)
  const listeners=[[win,'blur'],[win,'resize'],[win,'closed'],[w,'did-start-navigation'],[w,'destroyed'],[contents,'destroyed']]
  for(const [emitter,event] of listeners)emitter.once(event,dismiss)
  view.setBackgroundColor('#00000000')
  const bounds=tab.view.getBounds()
  const width=330
  const place=height=>{
   const [vw,vh]=win.getContentSize()
   const left=bounds.x+p.x,top=bounds.y+p.y
   const x=left+width<=vw?left-5:left-width+5
   const y=top+height<=vh?top-5:top-height+5
   view.setBounds({x:Math.max(0,Math.min(vw-width,x)),y:Math.max(0,Math.min(vh-height,y)),width,height:Math.min(height,vh)})
  }
  place(410)
  view.setVisible(false)
  win.contentView.addChildView(view)
  contents.setWindowOpenHandler(()=>({action:'deny'}))
  contents.on('will-navigate',e=>e.preventDefault())
  contents.ipc.once('sized',(_,height)=>{
   if(current!==dismiss||!actions.active())return dismiss()
   place(height)
   view.setVisible(true)
   contents.focus()
   contents.once('blur',()=>setImmediate(dismiss))
  })
  contents.ipc.once('choose',(_,id)=>{
   if(current!==dismiss)return
   dismiss()
   if(!w.isDestroyed()&&actions.active()){w.focus();act(id,p)}
  })
  Promise.all([
   contents.loadFile(path.join(__dirname,'page-menu.html')),
   win.webContents.executeJavaScript('('+theme.toString()+')()')
  ]).then(([,colors])=>{
   if(current!==dismiss||!actions.active())return dismiss()
   contents.send('display',{theme:colors,back:w.navigationHistory.canGoBack(),forward:w.navigationHistory.canGoForward(),source:/^https?:\/\//i.test(w.getURL())})
  }).catch(dismiss)
 }
}
module.exports={attach,close}
