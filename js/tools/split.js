window.startSplit = function () {
  'use strict';

  const zh=document.documentElement.lang.startsWith('zh');
  const byId = id => document.getElementById(id);
  const dropzone = byId('dz');
  const input = dropzone.querySelector('input[type="file"]');
  const form = byId('options');
  const mode = byId('mode');
  const list = byId('fileList');
  const run = byId('btnRun');
  const reset = byId('btnReset');
  const progress = byId('progress');
  const result = byId('result');
  const runLabel = run.textContent;
  const resetLabel = reset.textContent;
  const fields = { ranges: 'rangesField', everyN: 'everyNField', single: 'singleField' };
  let file;
  let worker;
  let busy = false, hint;

  function updateMode() {
    for (const [value, id] of Object.entries(fields)) {
      byId(id).style.display = mode.value === value ? '' : 'none';
    }
  }

  function stopWorker() {
    worker?.terminate();
    worker = undefined;
  }

  function renderProgress(percent, label) {
    progress.classList.add('active');
    progress.querySelector('.txt').textContent = label;
    progress.querySelector('.pct').textContent = Math.round(percent) + '%';
    progress.querySelector('.progress-bar').style.width = percent + '%';
  }

  function showResult(title, message) {
    const heading = document.createElement('h4');
    const detail = document.createElement('div');
    detail.className = 'result-meta';
    heading.textContent = title;
    detail.textContent = message;
    result.replaceChildren(heading, detail);
    result.classList.remove('is-error');
    result.classList.add('active');
    requestAnimationFrame(() => {
      if (result.isConnected && result.classList.contains('active')) result.scrollIntoView({ block: 'nearest' });
    });
  }

  function setBusy(value) {
    busy = value;
    clearTimeout(hint);
    if(value)hint=setTimeout(()=>{
      if(progress.querySelector('.pct').textContent==='0%')progress.querySelector('.txt').textContent=zh?'正在加载本地组件，可取消并重试':'Loading the local engine. You can cancel and retry.';
    },2200);
    input.disabled = value;
    form.inert = value;
    run.disabled = value || !file;
    run.textContent = value ? (zh?'正在拆分…':'Splitting…') : runLabel;
    reset.textContent = value ? (zh?'取消':'Cancel') : resetLabel;
  }

  function fail(message) {
    stopWorker();
    progress.classList.remove('active');
    showResult((zh?'拆分失败':'Split failed'), message);
    result.classList.add('is-error');
    setBusy(false);
  }

  function prepareWorker() {
    if (worker) return;
    const next = new Worker('/js/pdf-split/engine-4.js');
    worker = next;
    next.onerror = () => {
      if (worker !== next) return;
      if (busy) fail((zh?'拆分组件未能启动，请重试。':'The split engine could not start. Please try again.'));
      else stopWorker();
    };
  }

  function selectFile(next) {
    if (!next || busy) return;
    input.value = '';
    result.classList.remove('active');
    result.replaceChildren();
    progress.classList.remove('active');
    if (!next.size || (!/\.pdf$/i.test(next.name) && next.type !== 'application/pdf')) {
      file = undefined;
      list.textContent = (zh?'请选择一份非空的 PDF 文件。':'Please choose a non-empty PDF file.');
      setBusy(false);
      return;
    }
    file = next;
    list.textContent = `${zh?'已选择':'Selected'} · ${file.name}`;
    setBusy(false);
    try { prepareWorker(); } catch (_) { /* 点击拆分时反馈启动失败 */ }
  }

  form.addEventListener('input',()=>{result.replaceChildren();result.classList.remove('active');progress.classList.remove('active')});
  // 用户有选文件的意图时就预热，文件内容只在按下处理后交给本机计算。
  function warm(){try{prepareWorker()}catch{}}
  for(const type of ['pointerenter','focusin','dragenter'])dropzone.addEventListener(type,warm,{once:true});
  mode.addEventListener('change', updateMode);
  input.addEventListener('change', () => selectFile(input.files[0]));
  for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) {
    dropzone.addEventListener(type, event => {
      event.preventDefault();
      dropzone.classList.toggle('dragover', !busy && (type === 'dragenter' || type === 'dragover'));
      if (type === 'drop' && !busy) {
        const files = event.dataTransfer?.files;
        if (files?.length > 1) {
          reset.click();
          list.textContent = zh ? '每次只能拆分一份文件。' : 'Drop just one PDF at a time.';
        } else selectFile(files?.[0]);
      }
    });
  }
  updateMode();
  selectFile(input.files?.[0]);

  reset.addEventListener('click', () => {
    stopWorker();
    file = undefined;
    input.value = '';
    list.textContent = '';
    mode.value = mode.querySelector('option').value;
    for (const id of ['ranges', 'everyN', 'singlePage', 'outName']) {
      const field = byId(id);
      field.value = field.defaultValue;
    }
    updateMode();
    result.classList.remove('active');
    result.replaceChildren();
    progress.classList.remove('active');
    setBusy(false);
  });

  run.addEventListener('click', () => {
    if (!file || busy) return;
    const settings = {
      zh,mode: mode.value,
      ranges: byId('ranges').value,
      everyN: byId('everyN').value,
      singlePage: byId('singlePage').value,
      prefix: byId('outName').value.replace(/[\\/:*?"<>|]/g,'_').trim().slice(0,100) || 'split'
    };
    setBusy(true);
    result.classList.remove('active');
    result.replaceChildren();
    renderProgress(0, (zh?'开始拆分…':'Starting split…'));
    try {
      prepareWorker();
      const activeWorker = worker;
      activeWorker.onmessage = ({ data }) => {
        if (worker !== activeWorker) return;
        if (data.error) {
          fail(data.error);
          return;
        }
        if (!data.bytes) {
          renderProgress(data.progress, data.label);
          return;
        }
        renderProgress(100, (zh?'已完成':'Done'));
        showResult((zh?'拆分完成':'Split complete'), zh?`原文件共 ${data.total} 页，已生成 ${data.count} 份文档`:`${data.count} file(s) created from ${data.total} pages`);
        const download = document.createElement('button');
        download.type = 'button';
        download.id = 'dlBtn';
        download.className = 'btn btn-primary';
        download.textContent = (zh?'下载压缩包':'Download all (ZIP)');
        download.addEventListener('click', () => {
          const href = URL.createObjectURL(new Blob([data.bytes], { type: 'application/zip' }));
          const link = document.createElement('a');
          link.href = href;
          link.download = settings.prefix + '.zip';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(href), 1500);
        });
        result.appendChild(download);
        // 只在用户选择单独下载时解包，避免重复占用内存。
        const individual = document.createElement('details');
        individual.className = 'individual';
        const title = document.createElement('summary');
        title.textContent = zh ? '单独下载 PDF 文件' : 'Download individual PDFs';
        individual.appendChild(title);
        const info = document.createElement('div');
        info.setAttribute('role', 'status');
        individual.appendChild(info);
        let loading = false;
        individual.ontoggle = async () => {
          if (!individual.open || loading) return;
          loading = true;
          info.textContent = zh ? '正在读取文件…' : 'Opening files…';
          try {
            const zip = await window.loadJSZip();
            const archive = await zip.loadAsync(data.bytes);
            info.replaceChildren();
            for (const entry of Object.values(archive.files)) {
              if (entry.dir) continue;
              const save = document.createElement('button');
              save.type = 'button';
              save.className = 'btn btn-ghost';
              save.textContent = entry.name;
              save.onclick = async () => {
                save.disabled = true;
                try {
                  const pdf = await entry.async('uint8array');
                  window.downloadBlob(pdf, entry.name, 'application/pdf');
                } catch {
                  info.textContent = zh ? '请下载完整压缩包。' : 'Download the full ZIP instead.';
                } finally { save.disabled = false; }
              };
              individual.appendChild(save);
            }
          } catch {
            loading = false;
            info.textContent = zh ? '请重试或下载完整压缩包。' : 'Try again or download the full ZIP.';
          }
        };
        result.appendChild(individual);
        stopWorker();
        setBusy(false);
      };
      activeWorker.postMessage({ file, settings });
    } catch (error) {
      fail(error.message);
    }
  });
};
if (document.getElementById("dz")) window.startSplit();
