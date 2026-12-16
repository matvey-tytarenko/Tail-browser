const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('tail',{
 menu:fn=>ipcRenderer.on('menu',(_,section)=>fn(section)),
 records:(section,action,id)=>ipcRenderer.invoke('records',section,action,id),
 sites:(op,data)=>ipcRenderer.invoke('sites',op,data),
 maximized:fn=>ipcRenderer.on('maximized',(_,flag)=>fn(flag)),
 send:(...args)=>ipcRenderer.send('action',...args),
 state:fn=>ipcRenderer.on('state',(_,tabs)=>fn(tabs)),
 address:fn=>ipcRenderer.on('address',fn)
})
