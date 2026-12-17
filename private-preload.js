const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('privateTail',{
 send:(op,value)=>ipcRenderer.send('private-command',op,value),
 tabs:fn=>ipcRenderer.on('tabs',(_,rows)=>fn(rows)),
 address:fn=>ipcRenderer.on('address',()=>fn())
})
