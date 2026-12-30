(() => {
  const input = document.getElementById('check-sign-file');
  if (!input) return;
  const message = document.getElementById('check-sign-state');
  const zh = document.documentElement.lang.startsWith('zh');
  let reader, timeout;
  function finish(text) {
    if (reader) reader.terminate();
    reader = null;
    clearTimeout(timeout);
    message.textContent = text;
  }
  input.addEventListener('change', () => {
    const file = input.files[0];
    finish('');
    if (!file) return;
    if (!file.size || !/\.pdf$/i.test(file.name)) {
      return finish(zh ? '请选择非空的 PDF 文档。' : 'Select a non-empty PDF file.');
    }
    if (file.size > 20 * 1024 * 1024) {
      return finish(zh ? '超过 20 MB，请先压缩或拆分。' : 'Over 20 MB. Compress or split the PDF first.');
    }
    const failed = () => finish(zh ? '无法读取页数。请检查文件能否打开、是否加密，或直接在签署站检查。' : 'Cannot count pages. Check that the PDF opens without a password or try the signing tool.');
    message.textContent = zh ? '正在本机检查…' : 'Checking locally…';
    try {
      reader = new Worker('/js/check-sign-worker.js');
      reader.onerror = failed;
      reader.onmessage = ({data: pages}) => {
        if (!Number.isInteger(pages) || pages <= 0) return failed();
        const text = pages > 50
          ? (zh ? '超过 50 页，请先拆分。' : 'Over 50 pages. Split the file first.')
          : (zh ? '符合大小和页数限制。打开签署站后请重新选取文件。' : 'Within size and page limits. Select the file again in Fill and Sign.');
        finish(pages + (zh ? ' 页 · ' : (pages === 1 ? ' page · ' : ' pages · ')) + text);
      };
      timeout = setTimeout(failed, 12000);
      reader.postMessage(file);
    } catch { failed(); }
  });
  input.closest('details').addEventListener('toggle', event => {
    if (!event.currentTarget.open) {
      input.value = '';
      finish('');
    }
  });
})();
