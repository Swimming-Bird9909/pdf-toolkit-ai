window.startMerge = function () {
  'use strict';

  const input = document.querySelector('#dz input[type="file"]');
  const btn = document.getElementById('btnRun');
  const btnReset = document.getElementById('btnReset');
  const outName = document.getElementById('outName');
  const fileList = document.getElementById('fileList');
  const progress = document.getElementById('progress');
  const result = document.getElementById('result');
  const idleLabel = btn.textContent;
  const zh = document.documentElement.lang.startsWith('zh');
  const hint = document.getElementById('fileHint');
  const resetLabel = btnReset.textContent;
  let files = [];
  function clearDownload() {
    result.classList.remove('active');
    result.replaceChildren();
    progress.classList.remove('active');
  }
  outName.addEventListener('input', clearDownload);
  let worker;
  let busy = false;

  function stopWorker() {
    worker?.terminate();
    worker = undefined;
  }

  function showResult(title, message) {
    const heading = document.createElement('h4');
    heading.textContent = title;
    const detail = document.createElement('div');
    detail.className = 'result-meta';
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
    input.disabled = value;
    outName.disabled = value;
    btn.disabled = value || files.length < 2;
    btn.textContent = value ? (zh ? '合并中…' : 'Merging…') : idleLabel;
    btnReset.textContent = value ? (zh ? '取消' : 'Cancel') : resetLabel;
    fileList.inert = value;
  }

  function fail(message) {
    stopWorker();
    progress.classList.remove('active');
    showResult(zh ? '合并失败' : 'Merge failed', message);
    result.classList.add('is-error');
    setBusy(false);
  }

  function prepareWorker() {
    if (worker) return;
    const next = new Worker('/js/pdf-merge/worker-v1.js');
    worker = next;
    next.onerror = () => {
      if (worker !== next) return;
      if (busy) fail(zh ? '合并组件加载失败，请重试。' : 'The merge engine could not start. Please try again.');
      else stopWorker();
    };
  }

  function renderList() {
    clearDownload();
    hint.textContent = !files.length ? '' : files.length === 1
      ? (zh ? '请再添加一份文档。' : 'Add one more PDF to merge.')
      : (zh ? '使用箭头调整合并顺序。' : 'Use the arrows or drag to reorder.');

    fileList.replaceChildren();
    files.forEach((file, index) => {
      const row = document.createElement('div');
      row.className = 'file-row';
      row.draggable = true;
      row.innerHTML = '<span style="cursor:grab;">⠿</span><span class="name"></span><span class="size"></span><button type="button" class="x">×</button>';
      row.querySelector('.name').textContent = file.name;
      row.querySelector('.size').textContent = window.fmtSize(file.size);
      const remove = row.querySelector('.x');
      for (const offset of [-1, 1]) {
        const to = index + offset;
        const arrow = document.createElement('button');
        arrow.type = 'button';
        arrow.textContent = offset < 0 ? '↑' : '↓';
        const label = offset < 0 ? (zh ? '上移' : 'Move up') : (zh ? '下移' : 'Move down');
        arrow.setAttribute('aria-label', label + ' ' + file.name);
        arrow.disabled = !files[to];
        arrow.onclick = () => {
          files.splice(to, 0, files.splice(index, 1)[0]);
          renderList();
          const buttons = fileList.children[to].querySelectorAll('button');
          const target = buttons[offset < 0 ? 0 : 1];
          (target.disabled ? buttons[offset < 0 ? 1 : 0] : target).focus();
        };
        row.insertBefore(arrow, remove);
      }
      remove.setAttribute('aria-label', `${zh ? '移除' : 'Remove'} ${file.name}`);
      remove.addEventListener('click', () => {
        files.splice(index, 1);
        renderList();
      });
      row.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain', String(index)));
      row.addEventListener('dragover', event => event.preventDefault());
      row.addEventListener('drop', event => {
        event.preventDefault();
        const from = Number.parseInt(event.dataTransfer.getData('text/plain'), 10);
        if (!files[from] || from === index) return;
        files.splice(index, 0, files.splice(from, 1)[0]);
        renderList();
      });
      fileList.appendChild(row);
    });
    btn.disabled = busy || files.length < 2;
  }

  window.initDropzone('#dz', incoming => {
    if (busy) return;
    const batch = Array.from(incoming);
    const valid = batch.filter(file => file.size && (/\.pdf$/i.test(file.name) || file.type === 'application/pdf'));
    files.push(...valid);
    input.value = '';
    renderList();
    if (batch.length !== valid.length) {
      hint.textContent = zh ? '已跳过空文件或非 PDF 文件，请核对列表。' : 'Skipped empty or non-PDF files. Check the list before merging.';
    }
    if (files.length) {
      try { prepareWorker(); } catch (_) { /* 点击处理时显示错误并允许重试 */ }
    }
  });

  if (input.files.length) input.dispatchEvent(new Event('change'));
  btnReset.addEventListener('click', () => {
    stopWorker();
    files = [];
    input.value = '';
    outName.value = outName.defaultValue;
    result.classList.remove('active');
    progress.classList.remove('active');
    setBusy(false);
    renderList();
  });

  btn.addEventListener('click', () => {
    if (busy || files.length < 2) return;
    const name = outName.value.trim().replace(/[\\/:*?"<>|]/g, '_') || outName.defaultValue;
    const filename = /\.pdf$/i.test(name) ? name : name + '.pdf';
    setBusy(true);
    result.classList.remove('active');
    window.setProgress('#progress', 0, zh ? '开始合并…' : 'Starting merge…');
    try {
      prepareWorker();
      const active = worker;
      worker.onmessage = ({ data }) => {
        if (worker !== active) return;
        if (data.error) {
          fail(zh ? '请检查文件是否损坏或有密码，移除问题文件再重试。' : 'Check for damaged or password-protected PDFs, then try again.');
          return;
        }
        if (!data.bytes) {
          window.setProgress('#progress', data.progress, zh ? '正在处理文档…' : data.label);
          return;
        }

        window.setProgress('#progress', 100, zh ? '完成' : 'Done');
        showResult(zh ? `已合并 ${files.length} 份文档` : `Merged ${files.length} file(s)`, `${window.fmtSize(data.bytes.byteLength)} · ${data.pages} ${zh ? '页' : 'pages'}`);
        const download = document.createElement('button');
        download.type = 'button';
        download.id = 'dlBtn';
        download.className = 'btn btn-primary';
        download.textContent = `${zh ? '下载' : 'Download'} ${filename}`;
        download.addEventListener('click', () => window.downloadBlob(data.bytes, filename, 'application/pdf'));
        result.appendChild(download);
        stopWorker();
        setBusy(false);
      };
      worker.postMessage(files);
    } catch (error) {
      fail(error.message);
    }
  });
};
if (document.getElementById("dz")) window.startMerge();
