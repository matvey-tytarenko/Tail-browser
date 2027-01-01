const assert=require('node:assert/strict')
const select=require('../linux-release')
const image=(version,prefix='linux-')=>({
 tag_name:prefix+version,
 assets:[{name:'Tail-'+version+'-x86_64.AppImage',state:'uploaded',size:10}]
})
const release=image('1.2.11')
const entries=[image('1.2.9'),{...image('1.3.0'),draft:true},{...image('1.4.0'),prerelease:true},
 {tag_name:'v1.5.0',assets:[]},image('1.2.10','v'),release]
assert.deepEqual(select(entries),{version:'1.2.11',tag:'linux-1.2.11',file:release.assets[0].name})
assert.equal(select([release,image('1.2.12','v')]).tag,'v1.2.12')
assert.equal(select([{tag_name:'linux-1.2.12',assets:release.assets}]),undefined)
assert.equal(select([]),undefined)
console.log('Linux update selection OK')
