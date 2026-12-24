// Render GitHub activity as static, script-free SVGs. All dates are UTC.
import {readFileSync, writeFileSync} from 'node:fs';
import {label} from './lettering.mjs';
import {pathToFileURL} from 'node:url';
const day=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
const pretty=d=>new Date(d).toUTCString().slice(5,16).replace(/^0/,'');
const sky=readFileSync(new URL('./cabin.svg',import.meta.url),'utf8');
const cabin=sky.slice(sky.indexOf('<defs>'),sky.lastIndexOf('</svg>')).replaceAll('id="frame"','id="landscape"').replaceAll('#frame','#landscape');
const palette=['#373354','#6e61b1','#ac86ec','#ff92a4','#ffd082'];

// Use public list endpoints so counts exclude private repositories. Only
// non-fork default branches contribute commits. Count each SHA once.
export async function collect(owner, now=Date.now(), request=fetch) {
  if (!/^[a-zA-Z0-9-]{1,39}$/.test(owner)) throw Error('Invalid owner');
  const end=iso(now), start=iso(now-364*day), counts={}, seen=new Set();
  const headers={Accept:'application/vnd.github+json'};
  if(process.env.GITHUB_TOKEN) headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
  async function pages(path, params, allowEmpty=false){
    const all=[];
    for(let page=1;;page++){
      const url=new URL('https://api.github.com/'+path);
      url.search=new URLSearchParams({...params,per_page:100,page});
      const res=await request(url,{headers,signal:AbortSignal.timeout(30000)});
      if(allowEmpty && res.status===409 && /repository is empty/i.test(await res.text()))return [];
      if(!res.ok) throw Error(path+' returned HTTP '+res.status);
      const chunk=await res.json();
      if(!Array.isArray(chunk))throw Error('Expected a list at '+path);
      all.push(...chunk);
      if(chunk.length<100) return all;
    }
  }
  const repos=(await pages('users/'+owner+'/repos',{type:'owner',sort:'full_name'})).filter(repo=>!repo.private);
  if(!repos.length)throw Error('No public repositories returned');
  for (const repo of repos) {
    if(repo.fork) continue;
    const commits=await pages('repos/'+owner+'/'+encodeURIComponent(repo.name)+'/commits',
      {author:owner,since:start+'T00:00:00Z',until:end+'T23:59:59Z'},true);
    for(const item of commits){
      if(seen.has(item.sha))continue;
      const date=iso(item.commit.author.date);
      if(date<start||date>end)continue;
      seen.add(item.sha);
      counts[date]=(counts[date]||0)+1;
    }
  }
  return {start,end,counts,repos:repos.length};
}
export function calendar({start,end,counts,repos}) {
  if(Date.parse(end)-Date.parse(start)!==364*day)throw Error('Expected 365 days');
  const days=[], offset=new Date(start).getUTCDay();
  let total=0, active=0, streak=0, best=0;
  for(let i=0;i<365;i++){
    const date=iso(Date.parse(start)+i*day), n=counts[date]||0;
    if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid activity count');
    total+=n;
    if(n)active++;
    streak=n?streak+1:0;best=Math.max(best,streak);
    days.push({date,n,x:Math.floor((i+offset)/7),y:(i+offset)%7});
  }
  return {days,metrics:[repos,total,active,best+'d']};
}
// Sweep each week in one direction. Minimize the distance travelled while
// visiting every active cell, with small bends in otherwise empty stretches.
export function route(days){
  const targets=Array.from({length:53},()=>[]);
  for(const {x,y,n} of days)if(n) targets[x].push(y);
  let states=Array.from({length:7},(_,y)=>({cost:Math.abs(3-y),path:[[-2,y],[-1,y]]}));
  for(let x=0;x<53;x++){
    const col=targets[x];
    if(!col.length && x%4===1)col.push([1,5,2,4][Math.floor(x/4)%4]);
    const next=[];
    for(let out=0;out<=6;out++){
      let best=null;
      for(let enter=0;enter<=6;enter++){
        const prev=states[enter];
        if(!prev||!col.every(y=>y>=Math.min(enter,out)&&y<=Math.max(enter,out)))continue;
        const distance=Math.abs(out-enter);
        const cost=prev.cost+distance+0.015*Math.abs(out-3);
        if(best&&best.cost<=cost)continue;
        const path=prev.path.slice();
        for(let k=0;k<=distance;k++)path.push([x,enter+k*Math.sign(out-enter)]);
        best={cost,path};
      }
      next.push(best);
    }
    states=next;
  }
  const path=states.filter(Boolean).sort((a,b)=>a.cost-b.cost)[0].path;
  path.push([53,path.at(-1)[1]],[54,path.at(-1)[1]]);
  return path;
}
const rect=(x,y,w,h,fill,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>';
const text=(x,y,s,sz=14,color='#cbc6dd',anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+sz+'" font-family="Arial,Helvetica,sans-serif" text-anchor="'+anchor+'">'+s+'</text>';
const snakeColors=['#a8ffca','#6af9bf','#5fedbf','#58e6c1','#51dabc','#48ccbb','#48bbba','#48abbd','#539abf','#628bc1','#6f7bc3','#776ac1'];
export function render(snapshot,mobile=false,frame=null) {
  const {days,metrics}=calendar(snapshot), path=route(days);
  const width=mobile?400:800, footerY=mobile?276:242, gridY=mobile?211:121;
  const height=Math.floor(footerY+width*58/440);
  const steps=path.length+snakeColors.length+9, tick=Math.max(76,Math.min(155,18500/steps));
  const cycle=tick*steps;
  const startFrame=path.findIndex(([x])=>x===23);
  const at=new Map(path.map(([x,y],i)=>[x+','+y,i]));
  const pct=k=>+(k/steps*100).toFixed(5)+'%';
  const pos=([x,y])=>'translate('+(x*14)+'px,'+(y*14)+'px)';
  const angle=(k)=>k>0&&path[k][0]===path[k-1][0]?Math.sign(path[k][1]-path[k-1][1])*90:0;
  let css='@keyframes walk{'+path.map((p,i)=>pct(i)+'{transform:'+pos(p)+'}').join('')+'100%{transform:'+pos(path.at(-1))+'}}';
  css+='@keyframes turn{'+path.map((_,i)=>i===0||angle(i)!==angle(i-1)?pct(i)+'{transform:rotate('+angle(i)+'deg)}':'').join('')+'100%{transform:rotate(0deg)}}';
  const anim=(key,delay=0)=>key+' '+cycle+'ms steps(1,end) '+(delay-startFrame)*tick+'ms infinite';
  const top=['Public repos','Commits','Active days','Best streak'];
  const colors=['#ffbe7d','#b7a0ff','#72f1ca','#ff95b3'];
  let parts='';
  for(let i=0;i<4;i++){
    let cx=100+200*(mobile?i%2:i), y=mobile?Math.floor(i/2)*79:0;
    parts+=label(metrics[i],cx,y+16,3.85,colors[i],{center:true,shadow:'#503452',maxWidth:162});
    parts+=text(cx,y+68,top[i],15.5,'#edeaf6','middle');
    if(i%(mobile?2:4))parts+=rect(cx-100,y+20,1,46,'#423959');
  }
  const row=gridY-17;
  parts+=text(mobile?15:29,row,(mobile?'':'Public commits   ·   ')+pretty(snapshot.start)+' – '+pretty(snapshot.end)+(mobile?'':'   ·   UTC'),mobile?13:14);
  parts+=text(width-168,row,'Less',13);
  palette.forEach((color,i)=>{parts+=rect(width-131+i*14,row-10,11,11,color,2)});
  parts+=text(width-55,row,'More',13);
  parts+='<g transform="translate('+(mobile?15:30)+' '+gridY+') scale('+(mobile ? .5 : 1)+')"><g clip-path="url(#board)">';
  for(const {x,y,n,date} of days){
    const k=at.get(x+','+y);
    parts+='<g><title>'+date+' · '+n+' commit'+(n===1?'':'s')+'</title>'+rect(x*14,y*14,12,12,palette[0],2);
    if(n>0){
      const shade=n>=8?4:n>=4?3:n>=2?2:1;
      if(k===undefined) throw Error('Skipped an active day');
      const key='pick'+k;
      css+='@keyframes '+key+'{0%,100%{opacity:1}'+pct(k)+'{opacity:0}'+pct(steps-5)+'{opacity:1}}.'+key+'{animation:'+anim(key)+'}';
      const eaten=frame!==null && frame>=k && frame<steps-5;
      parts+='<g class="'+key+'" opacity="'+(eaten?0:1)+'">'+rect(x*14,y*14,12,12,palette[shade],2)+'</g>';
    }
    parts+='</g>';
  }
  for(let j=snakeColors.length-1;j>=0;j--){
    const k=(frame??startFrame)-j,[x,y]=path[Math.max(0,Math.min(path.length-1,k))];
    css+='.s'+j+'{animation:'+anim('walk',j)+'}';
    parts+='<g class="s'+j+'" transform="translate('+x*14+' '+y*14+')">';
    if(j===0){
      css+='.head{animation:'+anim('turn')+'}';
      parts+='<g transform="translate(6 6)"><g class="head" transform="rotate('+angle(Math.max(0,Math.min(path.length-1,k)))+')">'+
        '<path fill="#ff7690" d="M7 -1h5v-2h3v2h-2v2h2v2h-3V1H7z"/>'+
        rect(-8,-8,16,16,'#154355',3)+rect(-7,-7,14,14,snakeColors[0],3)+
        rect(-5,-6,7,2,'#e8ffde')+rect(1,-5,3,3,'#141628')+rect(1,2,3,3,'#141628')+'</g></g>';
    }else{
      const pad=Math.max(0,j-7);
      parts+=rect(pad,pad,12-pad*2,12-pad*2,snakeColors[j],2);
    }
    parts+='</g>';
  }
  parts+='</g></g>';
  const title=top.map((t,i)=>t+' '+metrics[i]).join(' · ')+'. Commits on public non-fork default branches. '+snapshot.start+' through '+snapshot.end+' UTC.';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" role="img"><title>'+title+'</title>'+
   '<defs><clipPath id="outer"><rect width="'+width+'" height="'+height+'" rx="10"/></clipPath><clipPath id="board"><rect x="-3" y="-3" width="746" height="104"/></clipPath></defs>'+
   (frame===null?'<style>@media (prefers-reduced-motion:no-preference){'+css+'}</style>':'')+
   '<g clip-path="url(#outer)">'+rect(0,0,width,height,'#191935')+parts+
   '<g transform="translate(0 '+footerY+') scale('+(width/440)+')">'+cabin+'</g></g></svg>\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const snapshot=await collect(process.env.GITHUB_REPOSITORY_OWNER||'I-AM-A-PROGRAMER');
  for(const mobile of [false,true]){
    const name=mobile?'activity-mobile.svg':'activity.svg';
    writeFileSync(new URL('../assets/'+name,import.meta.url),render(snapshot,mobile));
  }
  console.log(snapshot.end, calendar(snapshot).metrics);
}
