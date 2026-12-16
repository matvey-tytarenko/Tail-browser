window.draw=function(){
 const canvas=document.querySelector('canvas')
 if(canvas.hidden||canvas.parentElement.hidden){
  canvas.width=0;canvas.height=0;return
 }
 if(canvas.width===canvas.clientWidth&&canvas.height===canvas.clientHeight&&canvas.dataset.mode===db.mode)return
 canvas.dataset.mode=db.mode
 const c=canvas.getContext('2d'),w=canvas.width=canvas.clientWidth,h=canvas.height=canvas.clientHeight
 const game=db.mode==='game'
 let seed=123
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 function grad(colors,y=0,end=h){
 const g=c.createLinearGradient(0,y,0,end)
 colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
 }
 function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
 function poly(points,color,stroke=false){
 c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
 if(stroke){c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
 }
 c.fillStyle=grad(game?['#060819','#231951','#b32492','#0a122d']:['#15183e','#524790','#ee8faf','#ffbd97','#241f51'])
 c.fillRect(0,0,w,h)
 for(let i=0;i<420;i++)circle(rand()*w,rand()*h*.6,rand()*1.25,'#ffffff95')
 const x=w*.79,y=h*.23,r=h*.097
 c.shadowColor='#ffb3da';c.shadowBlur=42
 circle(x,y,r,game?grad(['#62ffeb','#9973ff'],y-r,y+r):'#fff1db')
 c.shadowBlur=0
 if(game){
 for(let i=0;i<7;i++)c.fillStyle='#1b1641',c.fillRect(x-r,y+i*r/7,r*2,2+i)
 for(let i=0;i<w;i+=24){
 const a=rand()*h*.24+h*.34
 c.fillStyle='#100e29';c.fillRect(i,h-a,25,a)
 for(let j=h-a+6;j<h*.7;j+=8)if(rand()>.42){c.fillStyle=rand()>.5?'#53ffe999':'#ee66ff99';c.fillRect(i+4,j,12,2)}
 }
 c.fillStyle=grad(['#321454','#080a1b'],h*.68);c.fillRect(0,h*.68,w,h)
 for(let i=-22;i<=22;i++)poly([[w/2+i*w/44,h*.68],[w/2+i*w/9,h]],'#40eadd69',true)
 for(let i=0;i<16;i++){const a=h*(.68+.32*(i/15)**3);poly([[0,a],[w,a]],'#40eadd77',true)}
 return
 }
 for(let i=0;i<44;i++){
 const a=rand()*w,b=h*(.31+rand()*.32)
 poly([[a-130,b],[a,b-3-rand()*6],[a+80,b]],'#ffd4db24')
 }
 for(let k=0;k<4;k++){
 const pts=[[0,h]]
 for(let i=0;i<=w+6;i+=6)pts.push([i,h*(.58+k*.085+.055*Math.sin(i/118+k*3)+.025*Math.cos(i/49+k)+rand()*.015)])
 pts.push([w,h]);poly(pts,['#94608c','#634677','#392e61','#201c42'][k])
 }
 // Torii gate
 c.save();c.translate(w*.135,h*.78);c.scale(h/750,h/750)
 c.fillStyle='#241939'
 for(const i of [-65,53])c.fillRect(i,-148,13,170)
 c.fillRect(-94,-120,188,9);c.fillRect(-6,-150,12,36)
 poly([[-114,-167],[0,-160],[114,-167],[102,-148],[-102,-148]],'#211735')
 c.restore()
 function branch(x,y,len,a,d){
 const X=x+Math.cos(a)*len,Y=y+Math.sin(a)*len
 c.lineWidth=d*2;poly([[x,y],[X,Y]],'#241937',true)
 if(d>1){branch(X,Y,len*.75,a-.25-rand()*.4,d-1);branch(X,Y,len*.78,a+.1+rand()*.5,d-1)}
 else for(let j=0;j<52;j++)circle(X+rand()*74-37,Y+rand()*42-21,rand()*7,['#b45088','#ec85ac','#ffb8cb','#713e76'][j%4])
 }
 branch(-20,h*.23,w*.105,-.5,6)
 for(let i=0;i<78;i++){
 c.save();c.translate(rand()*w,rand()*h);c.rotate(rand()*6);c.fillStyle='#ffb7d6ac';c.beginPath();c.ellipse(0,0,1+rand()*5,1.6,0,0,7);c.fill();c.restore()
 }
}
let artTimer
window.releaseArt=()=>{
 clearTimeout(artTimer)
 artTimer=setTimeout(draw,1500)
}
window.scheduleArt=()=>{
 clearTimeout(artTimer)
 artTimer=setTimeout(draw,120)
}
scheduleArt();window.onresize=scheduleArt

