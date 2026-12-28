importScripts('../pdf-merge/pdf-lib-1.17.1.min.js', './jszip-3.10.1.min.js');

self.onmessage = async ({ data: {file, settings} }) => {
  try {
    const source = await PDFLib.PDFDocument.load(await file.arrayBuffer());
    const total = source.getPageCount();
    const groups = computeGroups(total, settings);
    const zip = new JSZip();
    for (const [index, group] of groups.entries()) {
      self.postMessage({ progress: 5 + index / groups.length * 85, label: settings.zh?`处理中 ${index+1}/${groups.length}`:`Group ${index + 1}/${groups.length}…` });
      const part = await PDFLib.PDFDocument.create();
      const pages = await part.copyPages(source, group.pages.map(page => page - 1));
      for (const page of pages) part.addPage(page);
      zip.file(`${settings.prefix}_${group.label}.pdf`, await part.save());
    }
    self.postMessage({ progress: 95, label: settings.zh?'正在打包…':'Preparing download…' });
    const bytes = await zip.generateAsync({type:'uint8array'});
    self.postMessage({bytes, count:groups.length, total}, [bytes.buffer]);
  } catch (error) {
    self.postMessage({error: error.message || String(error)});
  }
};

function computeGroups(total, {zh,mode,ranges,everyN,singlePage}) {
  const fail=()=>{throw Error(zh?`文档共 ${total} 页。请填写有效的正整数页码或递增范围，不要重复同一组。`:`This PDF has ${total} pages. Use whole page numbers or ascending ranges, with no duplicate groups.`)};
  function pages(a,b){
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>total)fail();
    return {label:a===b?'p'+a:'p'+a+'-'+b,pages:Array.from({length:b-a+1},(_,i)=>a+i)};
  }
  if(mode==='single')return [pages(Number(singlePage),Number(singlePage))];
  if(mode==='everyN'){
    const n=Number(everyN);
    if(!Number.isInteger(n)||n<1||n>999)fail();
    return Array.from({length:Math.ceil(total/n)},(_,i)=>pages(i*n+1,Math.min((i+1)*n,total)));
  }
  const normalized=ranges.trim().replace(/\s*[-–—]\s*/g,'-').replace(/\s*[,;，；]\s*/g,',');
  const seen=new Set();
  return normalized.split(/,|\s+/).map(token=>{
    if(!/^\d+(-\d+)?$/.test(token))fail();
    const [a,b=a]=token.split('-').map(Number);
    const group=pages(a,b);
    if(seen.has(group.label))fail();
    seen.add(group.label);
    return group;
  });
}
