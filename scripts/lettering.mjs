// Original 7-pixel alphabet. Each hex byte encodes a row, left-aligned on the page.
const rows = {
 A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',E:'1f10101e10101f',F:'1f10101e101010',G:'0f10101311110f',
 H:'1111111f111111',I:'07020202020207',J:'0701010111110e',K:'11121418141211',L:'1010101010101f',M:'111b1515111111',N:'11191915131311',
 O:'0e11111111110e',P:'1e11111e101010',Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',U:'1111111111110e',
 V:'11111111110a04',W:'1111111515150a',X:'11110a040a1111',Y:'11110a04040404',Z:'1f01020408101f',
 a:'00000e010f110f',b:'10101e1111111e',c:'00000f1010100f',d:'01010f1111110f',e:'00000e111f100e',f:'0304040e040404',g:'00000f11110f010e',
 h:'10101e11111111',i:'01000101010101',j:'020002020202020c',k:'10101214181412',l:'02020202020201',m:'00001a15151515',n:'00001e11111111',o:'00000e1111110e',
 p:'00001e11111e1010',q:'00000f11110f0101',r:'00000b0c080808',s:'00000f100e011e',t:'04040e04040403',u:'0000111111110f',v:'00001111110a04',
 w:'0000111115150a',x:'0000110a040a11',y:'00001111110f010e',z:'00001f0204081f',
 0:'0e11131519110e',1:'040c040404040e',2:'0e11010204081f',3:'1e01010e01011e',4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',8:'0e11110e11110e',9:'0e11110f01010e',
 ' ':'00000000000000','/':'01010204081010','&':'0c12140815120d','+':'0004041f040400','-':'0000001f000000','!':'01010101010001','.':'00000000000001',',':'0000000000020204',':':'00010000010000'
};
export function letters(word) {
  let width=0, path='';
  for (const c of word) {
    if (!rows[c]) throw Error('Unknown character '+c);
    const bits=rows[c].match(/../g).map(b=>parseInt(b,16));
    const n=c===' '?3:Math.max(...bits).toString(2).length;
    bits.forEach((b,y)=>{
      const row=b.toString(2).padStart(n,'0');
      for (const run of row.matchAll(/1+/g)) {
        const len=run[0].length;
        path+='M'+(width+run.index)+' '+y+'h'+len+'v1h-'+len+'z';
      }
    });
    width+=n+1.2;
  }
  return {width:width-1.2,path};
}
export function label(word,x,y,size,color,opts={}) {
  const {path,width}=letters(String(word));
  const scale=opts.maxWidth?Math.min(size,opts.maxWidth/width):size;
  const left=x-(opts.center?scale*width/2:0);
  const face='<path fill="'+color+'" d="'+path+'"/>';
  return '<g shape-rendering="geometricPrecision" transform="translate('+left+' '+y+') scale('+scale+' '+size+')">'+(opts.shadow?'<path fill="'+opts.shadow+'" transform="translate(.35 .8)" d="'+path+'"/>':'')+face+'</g>';
}
