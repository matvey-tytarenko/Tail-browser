const shot=document.querySelector('#shot')
const buttons=document.querySelectorAll('[data-theme]')
for(const button of buttons){
 button.addEventListener('click',()=>{
  const theme=button.dataset.theme
  document.body.dataset.mode=theme
  shot.src=theme+'.png'
  shot.alt=theme==='anime'?'Tail с темой Аниме. Сакура и луна над горами':'Tail с темой Геймер. Неоновый город и бирюзовое солнце'
  for(const item of buttons)item.setAttribute('aria-pressed',String(item===button))
 })
}
