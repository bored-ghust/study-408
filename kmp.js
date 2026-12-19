const byId = id => document.getElementById(id);
const patterns = ['ABABAC','ABAABCAC','AAAAAB','ABCABCA','ABBABBA','ABACABA'];
const now = new Date();
let index = Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000)%patterns.length;
let cells;
const feedback = byId('feedback');

function explain(word,i) {
  if (!i) return {answer:0, tip:'首格按约定填 0。'};
  const prefix = word.slice(0,i);
  let n=i-1;
  while(n && !prefix.endsWith(prefix.slice(0,n))) n--;
  const why=n?'最长相等真前后缀是 '+prefix.slice(0,n):'没有非空的相等真前后缀';
  return {answer:n+1,tip:'只看 '+prefix+'，'+why+'。保留 '+n+' 位，下一次比较第 '+(n+1)+' 位。'};
}

function generate(word) {
  byId('pattern').value=word;
  const grid=byId('grid');
  grid.replaceChildren();
  cells=Array.from(word,(char,i)=>{
    const label=document.createElement('label');
    const input=document.createElement('input');
    input.inputMode='numeric';
    input.maxLength=2;
    input.autocomplete='off';
    input.setAttribute('aria-label','next['+(i+1)+']');
    input.oninput=()=>{label.className='';feedback.textContent=''};
    const letter=document.createElement('b');
    letter.textContent=char;
    label.append('j = '+(i+1),letter,input);
    grid.append(label);
    return {input,label,...explain(word,i),j:i+1};
  });
  feedback.textContent='';
}
function check(hint) {
  const errors=[];
  for (const cell of cells) {
    const right=cell.input.value.trim()===String(cell.answer);
    if (!hint) cell.label.className=right?'pass':'miss';
    if (!right) errors.push(cell);
  }
  const first=errors[0];
  if (!first) {
    feedback.textContent='全部正确！试试换一个模式串，再独立算一遍。';
    return;
  }
  feedback.textContent=(hint?'':('答对 '+(cells.length-errors.length)+' / '+cells.length+' 格。'))+
    '第 '+first.j+' 格：'+first.tip;
  first.input.focus();
  first.input.select();
}
byId('solve').onsubmit=e=>{e.preventDefault();check(false)};
byId('patternForm').onsubmit=e=>{e.preventDefault();generate(byId('pattern').value)};
byId('hint').onclick=()=>check(true);
byId('change').onclick=()=>{
  do {index=(index+1)%patterns.length} while(patterns[index]===byId('pattern').value);
  generate(patterns[index]);
};
generate(patterns[index]);
