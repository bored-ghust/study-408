import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
const path=mkdtempSync(tmpdir()+'/study-')+'/test.html';
execFileSync(process.execPath,['scripts/offline.mjs',path]);
const html=fs.readFileSync(path,'utf8');
const boot=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
const mem={};
for(const page of ['index','quiz','chapter','summary','wrong','kmp']){
 const nodes={};
 const element=()=>({click(){},innerHTML:'',value:'',children:[],append(...items){this.children.push(...items)},setAttribute(){},focus(){},select(){},remove(){},replaceChildren(){this.children=[]},classList:{toggle(){},add(){}},addEventListener(k,fn){this[k]=fn}});
 const el=id=>nodes[id]??=element();
 el('count').value='10';
 let rendered;
 const ctx=vm.createContext({Blob,setTimeout(){},URL,URLSearchParams,setInterval(){},window:element(),navigator:{},document:{...element(),createElement:element,querySelector:el,getElementById:el,write(x){rendered=x}},location:{search:'?page='+page+'&id=4',hash:'',href:'https://example.org/app.html'},localStorage:{getItem:k=>mem[k],setItem:(k,v)=>mem[k]=v}});
 vm.runInContext(boot,ctx);
 const code=rendered.slice(rendered.lastIndexOf('<script>')+8,rendered.lastIndexOf('</script>'));
 await vm.runInContext(code,ctx);
 if(page==='index'){
 assert.match(el('sum').innerHTML,/未学习 144/);
 el("tools").click({target:{id:"expBtn"}});
 el('begin').onclick();
 assert.match(el('daily').innerHTML,/数据的四种基本逻辑结构是什么/);
 el('flip').onclick();
 el('daily').click({target:{matches:()=>true,dataset:{rate:'1'}}});
 assert.equal(JSON.parse(mem['study.v2']).subjects.ds.mark['ds-1-1-1'],1);
 el('q').input({target:{value:'KMP'}});
 assert.match(el('hits').innerHTML,/chapter.html/);
 }
 if(page==='quiz')assert.match(el('box').innerHTML,/qcard/);
 if(page==='chapter')assert.match(el('tree').innerHTML,/关联学习/);
 if(page==='kmp'){
 for(let length=2;length<=9;length++)for(let n=0;n<2**length;n++){
 const word=n.toString(2).padStart(length,'0').replaceAll('1','A').replaceAll('0','B');
 el('pattern').value=word;el('patternForm').onsubmit({preventDefault(){}});
 const grid=el('grid').children;
 grid.forEach((label,i)=>{
 let answer=i?1:0;
 for(let k=1;k<i;k++)if(word.slice(0,k)===word.slice(i-k,i))answer=k+1;
 label.children[2].value=String(answer);
 });
 el('solve').onsubmit({preventDefault(){}});
 assert.match(el('feedback').textContent,/全部正确/);
 }
 el('grid').children[1].children[2].value='0';
 el('solve').onsubmit({preventDefault(){}});
 assert.match(el('feedback').textContent,/第 2 格/);
 }
 console.log(page,'ok');
}
fs.unlinkSync(path);
