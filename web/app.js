const $=s=>document.getElementById(s), set=(s,v)=>$(s).textContent=v, code=['合格','超差','无输出'];
const notes=['保持合格','新引入','丢失合格','真正改对','持续超差','错误转空','恢复合格','恢复超差','持续缺测'];
const num=(x,p=6)=>x==null?'—':Number(x.toFixed(p)).toString();
const xss=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// User choice is independent of byte equality. A user-selected plan sticks
// across measurement imports until explicit removal or example reset.
let plan=planDemo,planLabel='同源示例清单',hasDemo=true,lock=false;
let planTicket=0,sourceBusy=false,planBusy=false;
function banner(status,label,note){
 $('planBar').dataset.state=status;set('flag',label);set('info',note);$('detach').disabled=plan===null&&!lock;
}
let src=demo,name='合成示例',data,cur,mode='all',rows=[],page=0,header=[],version=0;
const sum=(c,...keys)=>keys.reduce((s,i)=>s+c[i],0);
const down=(name,body,type)=>{
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([body],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function fail(t){
 banner('blocked','未出分',planLabel||'检查输入');$('scope').disabled=true;
 $('notice').hidden=false;set('notice',t);$('report').hidden=true;$('json').disabled=true;
 set('title','未生成可用结果');set('caption','核对输入后再计算。旧批次结果已隐藏。');set('msg',name);
 data=null;cur=null;rows=[]
}
function run(keep=false){
 if(sourceBusy||planBusy){fail('正在读取文件，请稍候。');return}
 const idx=keep?$('scope').selectedIndex:0;
 if(lock){fail('采集清单无法读取。请重新选择清单或明确移除清单。');return}
 const tol=$('tol').value.trim();
 try{data=JSON.parse(plan===null?analyze_text(src,tol):analyze_checked(src,tol,plan))}catch{fail('解析失败，请检查文件和数值范围。');return}
 if(data.error){
   const why=data.error;
   const message=/manifest|extra measurement/.test(why)?'采集清单未通过。请检查整线遗漏、编号、顺序、参考值及清单格式。':'输入未通过。';
   fail(message+' '+why);return
 }
 $('scope').disabled=false;
 if(data.coverage_check==='matched')banner('ok',hasDemo?'示例清单一致':'已逐行核对',planLabel+' · '+data.total.count+' 个位置。仅证明两份输入相符。');
 else banner('warn','未核对采集范围','仅按当前文件计分，不能排除首尾缺行或整线丢失。');
 $('notice').hidden=true;$('report').hidden=false;$('json').disabled=false;
 const s=$('scope');s.replaceChildren(new Option('全部测线','0'));
 data.by_line.forEach((v,i)=>s.add(new Option(v.line,String(i+1))));
 s.selectedIndex=Math.min(Math.max(idx,0),data.by_line.length);show()
}
function show(){
 if(!data)return;
 const n=$('scope').selectedIndex;cur=n===0?data.total:data.by_line[n-1];const c=cur.cells;
 const old=sum(c,3,4,5),now=sum(c,1,4,7),valid=cur.count-cur.unknown;
 const pair=sum(c,0,1,3,4),a=valid-sum(c,6,7,8),b=valid-sum(c,2,5,8);
 set('msg',name+'　/　'+(cur.line||'全批')+'　/　容差 '+num(data.tolerance,6));
 set('title',!valid?'没有可用于判定的参考值':('超差 '+old+' → '+now+'，'+c[3]+' 个改对，'+c[5]+' 个转为无输出'));
 set('caption','总计 '+cur.count+' 个位置。无参考 '+cur.unknown+' 个，其中旧版输出 '+cur.orphan_a+' 个、新版输出 '+cur.orphan_b+' 个。');
 const util=[['有参考的位置',valid+' / '+cur.count,'不将空参考计为正确'],['有参考且有输出',a+' → '+b,'共同输出 '+pair+' 个'],['共同样本 P95',num(cur.p95_a)+' → '+num(cur.p95_b),'绝对误差，单位同输入'],['最长连续缺口',cur.longest_a+' → '+cur.longest_b,'含无参考位置，不跨线']];
 $('cards').innerHTML=util.map(([t,v,p])=>'<article><small>'+t+'</small><b>'+v+'</b><small>'+p+'</small></article>').join('');
 $('cells').innerHTML='<small>旧 / 新</small>'+code.map(s=>'<small>'+s+'</small>').join('')+c.map((v,i)=>(i%3===0?'<small>'+code[i/3]+'</small>':'')+'<button data-cell="'+i+'" class="tile '+([3,6].includes(i)?'green':[1,2,5,7].includes(i)?'orange':i===8?'off':'')+'">'+v+'<span>'+notes[i]+'</span></button>').join('');
 set('cellnote','由有到无 '+sum(c,2,5)+' 个，由无到有 '+sum(c,6,7)+' 个。双方均缺 '+c[8]+' 个。');
 $('groups').innerHTML=table(['测线','有参考 / 总数','旧超差 → 新','旧无输出 → 新¹','共同 P95','最长缺口'],data.by_line.map((g,i)=>['<button data-line="'+(i+1)+'">'+xss(g.line)+'</button>',(g.count-g.unknown)+' / '+g.count,sum(g.cells,3,4,5)+' → '+sum(g.cells,1,4,7),sum(g.cells,6,7,8)+' → '+sum(g.cells,2,5,8),num(g.p95_a)+' → '+num(g.p95_b),g.longest_a+' → '+g.longest_b]))+'<small>¹ 此列仅限有参考的位置。点击测线切换，顶部下拉框可回到全批。</small>';
 calc();details(c[5]?5:'all',false)
}
function table(t,r){
 return '<table><thead><tr>'+t.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+r.map(line=>'<tr>'+line.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
function calc(){
 if(!cur)return;
 const c=cur.cells,w=+$('weight').value;
 const a=sum(c,3,4,5)+sum(c,6,7,8)*w,b=sum(c,1,4,7)+sum(c,2,5,8)*w;
 const f=x=>cur.bad_delta+cur.missing_delta*x,k=cur.crossing;
 const bound=Math.max(1,Math.abs(f(0)),Math.abs(f(6)));
 const x=v=>43+63*v,y=v=>70-50*v/bound;
 let st='<g font-family="Arial,sans-serif" font-size="12" fill="#597279">';
 for(const v of [bound,0,-bound])st+='<path d="M43 '+y(v)+'H421" stroke="'+(v?'#dae3e1':'#7c9292')+'"/><text text-anchor="end" x="36" y="'+(y(v)+4)+'">'+v+'</text>';
 for(let i=0;i<=6;i++)st+='<text x="'+x(i)+'" y="142" text-anchor="middle">'+i+'×</text>';
 const cuts=k>0&&k<6?[0,k,6]:[0,6];
 for(let i=1;i<cuts.length;i++){
  const l=cuts[i-1],h=cuts[i];
  st+='<path d="M'+x(l)+' '+y(f(l))+' L'+x(h)+' '+y(f(h))+'" stroke-width="3.5" stroke="'+(f((l+h)/2)>0?'#b35733':'#007569')+'"/>'
 }
 if(k!=null&&k<=6)st+='<circle cx="'+x(k)+'" cy="70" r="4.5" fill="white" stroke="#1d3737" stroke-width="2"/>';
 st+='<path d="M'+x(w)+' 10V123" stroke="#7e918d" stroke-dasharray="4 4"/><circle cx="'+x(w)+'" cy="'+y(f(w))+'" r="6" fill="#123a41" stroke="white" stroke-width="2"/></g>';
 $('plot').innerHTML=st;set('cost',w.toFixed(1)+' ×');
 const diff=Math.round(f(w)*10)/10,ok=cur.count>cur.unknown;
 set('decision',!ok?'暂无可比较记录':!diff?'两个版本持平':'新版成本'+(diff>0?'高 ':'低 ')+Math.abs(diff));
 $('decision').className=diff>0?'bad':'good';$('decision').style.color=diff>0?'#a44322':'#026a60';
 set('cross',!ok?'无参考':k!=null?'持平点 '+num(k,4)+' ×':cur.bad_delta===0&&cur.missing_delta===0?'全部持平':'非负范围无交点');
 set('calc',ok?'旧版 '+num(a,1)+'　新版 '+num(b,1)+'　｜　纵轴为新版减旧版，负值更省。':'未计成本。空白不按正确处理。')
}
function details(which,jump=true) {
 if(!data)return;mode=which;page=0;
 const gaps=mode==='gaps';
 const group=r=>!cur.line||r.line===cur.line;
 const state=(t,has)=>t==null?(has?'无参考·有值':'无参考·空白'):code[t];
 header=gaps?['测线','版本','缺口起点','缺口终点','连续长度']:['测线','位置','旧状态','新状态','旧误差','新误差'];
 rows=gaps?data.gaps.filter(group).map(r=>[r.line,r.side==='before'?'旧版':'新版',r.first,r.last,r.last-r.first+1]).sort((p,q)=>q[4]-p[4]):data.records.filter(r=>group(r)&&(mode==='all'||(r.before!=null&&r.before*3+r.after===mode))).map(r=>[r.line,r.seq,state(r.before,r.output_a),state(r.after,r.output_b),num(r.error_a,6),num(r.error_b,6)]);
 document.querySelectorAll('[data-cell]').forEach(el=>el.classList.toggle('on',Number(el.dataset.cell)===mode));
 set('subset',(gaps?'连续缺口':mode==='all'?'全部位置':notes[mode])+'　'+rows.length+' 条');draw();
 if(jump)$('detail').scrollIntoView({block:'start'})
}
function draw(){
 const begin=page*25;
 $('items').innerHTML=rows.length?table(header,rows.slice(begin,begin+25).map(r=>r.map(xss))):'<p>此筛选下没有记录。</p>';
 $('prev').disabled=!page;$('next').disabled=begin+25>=rows.length;$('export').disabled=!rows.length;set('page',rows.length?'第 '+(begin+1)+'–'+Math.min(begin+25,rows.length)+' 条，共 '+rows.length+' 条':'')
}
function loadFile(text,n){name=n;src=text;run()}
function synthetic(cut){version++;planTicket++;sourceBusy=false;planBusy=false;plan=planDemo;planLabel='同源示例清单';hasDemo=true;lock=false;$('tol').value='0.30';$('weight').value=1;loadFile(cut?cutDemo:demo,cut?'截短示例':'合成示例')}
$('lose').onclick=()=>synthetic(true);
$('schema').onclick=()=>down('plan-template.csv','\uFEFFline,seq,truth\r\nA,0,0\r\nA,1,1\r\n','text/csv;charset=utf-8');
$('attach').onclick=()=>$('manifest').click();
$('detach').onclick=()=>{planTicket++;planBusy=false;plan=null;lock=false;hasDemo=false;planLabel='';run()};
$('manifest').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;e.target.value='';const id=++planTicket;
 hasDemo=false;planBusy=true;
 lock=true;planLabel=f.name;plan='';fail('正在读取清单');
 try{ if(f.size>8000000)throw Error();const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
 if(id===planTicket){planBusy=false;plan=text;lock=false;run()}}
 catch{if(id===planTicket){planBusy=false;fail('采集清单不能读取。请使用 8 MB 以内的 UTF-8 文件。')}}
};
$('open').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;e.target.value='';const id=++version;name=f.name;
 if(hasDemo){plan=null;planLabel='';lock=false}
 hasDemo=false;src='';sourceBusy=true;fail('正在读取测量结果');
 try{if(f.size>8000000)throw Error();const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(id===version){sourceBusy=false;loadFile(text,f.name)}}
 catch{if(id===version){sourceBusy=false;src='';fail('文件不能读取。请选择 8 MB 以内的 UTF-8 文件。')}}
};
$('scope').onchange=show;$('go').onclick=()=>run(true);
$('tol').onkeydown=e=>{if(e.key==='Enter')run(true)};
$('tol').oninput=()=>{if(data)fail('容差已改动。点击重算后查看结果。')};
$('weight').oninput=calc;
$('cells').onclick=e=>{const b=e.target.closest('button');if(b)details(+b.dataset.cell)};
$('groups').onclick=e=>{const b=e.target.closest('button');if(b){$('scope').selectedIndex=+b.dataset.line;show();$('title').scrollIntoView()}};
$('prev').onclick=()=>{page--;draw()};$('next').onclick=()=>{page++;draw()};
$('gaps').onclick=()=>details('gaps');$('all').onclick=()=>details('all');
$('reset').onclick=()=>synthetic(false);
$('json').onclick=()=>{if(data)down('profilepair-all.json',JSON.stringify(data),'application/json')};
$('template').onclick=()=>down('profiles-template.csv','\uFEFFline,seq,truth,before,after\r\nA,0,0,0,0.1\r\nA,1,1,2,\r\n','text/csv;charset=utf-8');
const safe=t=>'"'+(typeof t==='string'&&/^[\s\uFEFF]*[=+@＝＋－＠\-]/.test(t)?"'":"")+String(t).replaceAll('"','""')+'"';
$('export').onclick=()=>{if(data)down('selection.csv','\uFEFF'+[header,...rows].map(r=>r.map(safe).join(',')).join('\r\n'),'text/csv;charset=utf-8')};
run()
