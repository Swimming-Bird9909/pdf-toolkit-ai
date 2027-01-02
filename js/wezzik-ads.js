(() => {
  'use strict';
  const config = {"host": "wezzik.com", "google": "4256306015", "googleReady": false};
  const area = document.querySelector('aside[data-wezzik-ad]');
  if (!area || area.dataset.initialized || window !== top || location.hostname !== config.host ||
      !window.IntersectionObserver || !window.ResizeObserver ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  // 已经放置谷歌自动广告的页面不再叠加横幅。
  const existing = () => !!document.querySelector('script[src*="googlesyndication.com/pagead/js/adsbygoogle"],ins.adsbygoogle');
  if (existing()) return;
  area.dataset.initialized = '1';
  const frameUrl = new URL('wz-unit.html',document.currentScript.src);
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = document.currentScript.src.replace('.js', '.css');
  document.head.append(css);
  const storage = 'wezzik.banner.v1';
  let choice = '';
  try { choice = sessionStorage.getItem(storage) || ''; } catch {}
  let observer, timer, status, frame;
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    return el;
  };
  const box = node('div');
  box.className = 'wz-unit';
  box.hidden = true;
  const controls = node('div');
  controls.className = 'wz-choices';
  area.append(box, controls);
  const copy = {
    en: ['Advertisement','Optional banner · Off','Allow banner','Decline','Turn off banner','If you allow this banner, Adsterra and its partners may use cookies, your IP address and device information to select and measure ads. Your choice applies to this tab. You can change it here at any time.','Banner unavailable'],
    zh: ['广告','可选横幅广告 · 已关闭','允许横幅','拒绝','关闭横幅','允许后，Adsterra 及其合作伙伴可能使用浏览器跟踪技术、网络地址和设备信息来选择广告和统计展示。选择仅在本标签页有效，可随时在这里更改。','暂无可用广告'],
    ar: ['إعلان','إعلان اختياري · متوقف','السماح بالإعلان','رفض','إيقاف الإعلان','عند السماح، قد تستخدم Adsterra وشركاؤها ملفات تعريف الارتباط وعنوان الإنترنت ومعلومات الجهاز لاختيار الإعلانات وقياسها. يسري اختيارك على علامة التبويب هذه ويمكنك تغييره هنا.','الإعلان غير متاح']
  };
  const lang = () => document.documentElement.lang.split('-')[0];
  const words = () => copy[lang()] || copy.en;
  const label = node('span');
  const button = (text, value) => {
    const b = node('button', text);
    b.type = 'button';
    b.onclick = () => {
      choice = value;
      try { sessionStorage.setItem(storage, value); } catch {}
      render();
      controls.querySelector('button,summary')?.focus({preventScroll:true});
    };
    return b;
  };
  function clear() {
    observer?.disconnect();
    status?.disconnect();
    clearTimeout(timer);
    box.replaceChildren();
    box.hidden = true;
    frame = null;
  }
  function unavailable() {
    clear();
    controls.prepend(node('span',words()[6]));
  }
  window.addEventListener('message', e => {
    if (!frame || e.source !== frame.contentWindow) return;
    if (e.data === 'wz-failed') unavailable();
    if (e.data === 'wz-ready') clearTimeout(timer);
  });
  function banner() {
    frame = node('iframe');
    frame.title = words()[0];
    frame.width = 320;
    frame.height = 50;
    frame.sandbox = 'allow-scripts allow-popups';
    frame.referrerPolicy = 'origin';
    frame.onerror = unavailable;
    frame.src = frameUrl.href;
    box.append(frame);
  }
  // 仅在谷歌已核准、已核对自动广告且另有明确渠道授权时使用。
  function google() {
    const unit = node('ins');
    unit.className = 'adsbygoogle';
    unit.dataset.adClient = 'ca-pub-2353861479442421';
    unit.dataset.adSlot = config.google;
    unit.dataset.adFormat = 'horizontal';
    unit.dataset.fullWidthResponsive = 'false';
    status = new MutationObserver(() => {
      if (unit.dataset.adStatus === 'unfilled') unavailable();
      if (unit.dataset.adStatus === 'filled') clearTimeout(timer);
    });
    status.observe(unit,{attributes:true,attributeFilter:['data-ad-status']});
    box.append(unit);
    const script = node('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+unit.dataset.adClient;
    script.onerror = unavailable;
    document.head.append(script);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { unavailable(); }
  }
  function render() {
    clear();
    controls.replaceChildren();
    const w = words();
    area.lang = copy[lang()] ? lang() : 'en';
    area.dir = area.lang === 'ar' ? 'rtl' : 'ltr';
    area.setAttribute('aria-label',w[0]);
    const useGoogle = config.googleReady && area.dataset.wezzikAd === 'tool';
    if (useGoogle && window.wezzikAdConsent?.google !== true) { area.hidden = true; return; }
    area.hidden = false;
    if (!useGoogle && choice !== 'yes') {
      const details = node('details');
      const summary = node('summary',w[1]);
      details.append(summary,node('p',w[5]),button(w[2],'yes'),button(w[3],'no'));
      controls.append(details);
      return;
    }
    if (!useGoogle) controls.append(button(w[4],'no'));
    label.textContent = w[0];
    box.append(label);
    box.hidden = false;
    observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      if (existing() || area.clientWidth < 320 || area.hidden) return clear();
      timer = setTimeout(unavailable, 12000);
      if (useGoogle) google(); else banner();
    }, {rootMargin:'100px 0px'});
    observer.observe(box);
  }
  let wide;
  const size = new ResizeObserver(() => {
    const fit = area.parentElement.getBoundingClientRect().width - parseFloat(getComputedStyle(area.parentElement).paddingLeft) - parseFloat(getComputedStyle(area.parentElement).paddingRight) >= 320;
    if (fit === wide) return;
    wide = fit;
    if (fit) render(); else { clear(); area.hidden = true; }
  });
  size.observe(area.parentElement);
  new MutationObserver(() => { if (!wide) return;
    if (!frame) return render();
    area.lang = copy[lang()] ? lang() : 'en';
    area.dir = area.lang === 'ar' ? 'rtl' : 'ltr';
    label.textContent = frame.title = words()[0];
    area.setAttribute('aria-label',words()[0]);
    controls.querySelector('button').textContent = words()[4]; }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  if (config.googleReady) window.addEventListener('wezzik-ad-consent',()=>{if(wide)render()});
})();
