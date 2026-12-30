(() => {
  const zh = document.documentElement.lang.startsWith('zh');
  const bar = document.querySelector('.filterbar');
  const hint = document.getElementById('saveHint');
  const storage = 'wezzik.saved.tools';
  const saved = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(storage) || '[]')) saved.add(id);
  } catch { /* 隐私模式下仍可在当前页面使用收藏 */ }
  let filter = 'all';
  function refresh() {
    let count = 0;
    for (const button of bar.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', button.dataset.filter === filter);
    }
    for (const card of document.querySelectorAll('[data-kind]')) {
      const button = card.querySelector('button');
      const active = saved.has(button.dataset.save);
      button.hidden = false;
      button.setAttribute('aria-pressed', active);
      card.hidden = filter === 'saved' ? !active : filter !== 'all' && filter !== card.dataset.kind;
      if (!card.hidden) count++;
    }
    hint.textContent = count ? '' : (zh ? '还没有收藏。点击工具右上角的书签即可收藏。' : 'No saved tools yet. Select the bookmark on any tool to save it here.');
  }
  bar.hidden = false;
  bar.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    filter = button.dataset.filter;
    refresh();
  });
  document.querySelector('.desk-grid').addEventListener('click', event => {
    const button = event.target.closest('[data-save]');
    if (!button) return;
    const id = button.dataset.save;
    if (saved.has(id)) saved.delete(id);
    else saved.add(id);
    refresh();
    if (button.closest('article').hidden) bar.querySelector('[data-filter=saved]').focus();
    try { localStorage.setItem(storage, JSON.stringify([...saved])); }
    catch { hint.textContent = zh ? '仅本次打开有效。' : 'Saved for this visit only.'; }
  });
  refresh();

  // 保留原链接，脚本未加载或浏览器不支持弹窗时仍能打开独立工具页。
  const dialog = document.getElementById('quickDesk');
  const mount = document.getElementById('mount');
  if (!dialog.showModal) return;
  document.querySelector('main').addEventListener('click', event => {
    if (event.button || event.metaKey || event.shiftKey || event.altKey || event.ctrlKey) return;
    const link = event.target.closest('a[href]');
    const match = link?.getAttribute('href').match(/^tools\/(merge|split)\.html$/);
    if (!match) return;
    const name = match[1];
    const start = name === 'merge' ? window.startMerge : window.startSplit;
    if (!start) return;
    mount.replaceChildren(document.getElementById(name + 'Desk').content.cloneNode(true));
    document.getElementById('quickTitle').textContent = document.querySelector('[data-save="' + name + '"]').parentElement.querySelector('h2').textContent;
    start();
    dialog.showModal();
    dialog.scrollTop = 0;
    event.preventDefault();
  });
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    mount.querySelector('#btnReset')?.click();
    mount.replaceChildren();
  });
})();
