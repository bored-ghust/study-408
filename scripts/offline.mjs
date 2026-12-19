import {readFileSync,writeFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(p,'utf8');
const strip=s=>s.replace(/^import [^;]*;/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
const modules=['legacy-map','migration','store','subjects','app'].map(p=>strip(read(p+'.js')));
modules[2]=modules[2].replace('const store = {','const root = {');
modules[3]='async function fetchJSON(path){return files[path]}\n'+modules[3].slice(modules[3].indexOf('async function loadManifest'),modules[3].indexOf('function allPoints'));
const common=modules.join('\n');
const pages={},scripts={},files={};
for(const path of ['subjects.json',...JSON.parse(read('subjects.json')).subjects.flatMap(s=>[s.data,s.questions]).filter(Boolean)])files[path]=JSON.parse(read(path));
for(const page of ['index','chapter','summary','quiz','wrong','kmp']){
 const [html,body]=read(page+'.html').split('<script type="module"');
 pages[page]=html.slice(html.indexOf('<head>')).replace(/<link .*?>/g,'')+'<style>'+read('style.css')+'</style>';
 const code=page==='kmp'?read('kmp.js'):common+'\n{\n'+strip(body.slice(1).split('</script>')[0]).replace(/^if \('serviceWorker'.*$/gm,'')+'\n}';
 scripts[page]='(async()=>{\n'+code+'\n})()';
 new Script(scripts[page]);
}
const encode=x=>JSON.stringify(x).replaceAll('<','\\u003c');
const boot=`const pages=${encode(pages)},files=${encode(files)},scripts=${encode(scripts)};
const route=new URLSearchParams(location.search).get('page');
const selected=Object.hasOwn(pages,route)?route:'index';
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');
 if(!a)return;
 const dest=new URL(a.href,location.href);
 const key=dest.pathname.split('/').pop().replace(/\\.html$/,'');
 if(!Object.hasOwn(pages,key))return;
 e.preventDefault();
 dest.searchParams.set('page',key);
 location.assign(dest.search+dest.hash);
});
document.write(pages[selected]+'<script>'+scripts[selected]+'<\\/script></body></html>');`;
new Script(boot);
writeFileSync(process.argv[2]||'study408-v031.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><script>'+boot+'</script>');
