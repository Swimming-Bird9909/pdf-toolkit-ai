(function () {
  'use strict';

  const recipient = 'qiuliang087@gmail.com';
  const zh = document.documentElement.lang.startsWith('zh');
  const label = (cn, en) => zh ? cn : en;
  let previousFocus;
  let previousOverflow;

  /* ---------- SVG Icons ---------- */
  var ICON_SPEECH = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var ICON_BULB = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5.76.76 1.23 1.52 1.41 2.5"/></svg>';
  var ICON_BUG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="6" width="8" height="13" rx="4"/><path d="M19 7l-3 2"/><path d="M5 7l3 2"/><path d="M19 13h-3"/><path d="M5 13h3"/><path d="M19 17l-3-2"/><path d="M5 17l3-2"/><path d="M12 6V4"/><path d="M10 4h4"/></svg>';
  var ICON_EDIT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';

  /* ---------- Inject nav button ---------- */
  function injectButton() {
    if (document.querySelector('.feedback-trigger')) return;
    var navCta = document.querySelector('.nav-cta');
    if (!navCta) return;

    var btn = document.createElement('button');
    btn.className = 'feedback-trigger';
    btn.setAttribute('aria-label', document.documentElement.lang.startsWith('zh') ? '提交反馈' : 'Send feedback');
    btn.type = 'button';
    btn.innerHTML = ICON_SPEECH + '<span>' + label('反馈', 'Feedback') + '</span>';
    btn.addEventListener('click', openModal);
    const menu = document.querySelector('.nav-inner .nav-links');
    const compact = matchMedia('(max-width: 580px)');
    function placeFeedback() {
      if (menu && compact.matches) menu.appendChild(btn);
      else navCta.insertBefore(btn, navCta.firstChild);
    }
    placeFeedback();
    compact.addEventListener('change', placeFeedback);
  }

  // 两个反馈入口共用本地草稿，不把姓名、留言或页面参数提交给第三方。
  function bindDraft(form, contact) {
    const actions = form.querySelector('.mail-actions');
    actions.innerHTML = `
      <button type="submit" class="btn btn-primary" ${contact ? 'id="contactSubmit"' : ''}>${label('打开邮箱写信', 'Open email app')}</button>
      <button type="button" class="btn btn-ghost mail-copy">${label('复制留言', 'Copy message')}</button>
      <div class="mail-to">${label('收件人', 'To')} <a href="mailto:${recipient}">${recipient}</a></div>
      <p role="status" aria-live="polite" ${contact ? 'id="contactStatus"' : ''}></p>
      <textarea readonly hidden rows="5" aria-label="${label('可复制的邮件内容', 'Email text to copy')}"></textarea>`;
    const status = actions.querySelector('[role=status]');
    const manual = actions.querySelector('textarea');
    const message = form.elements.namedItem(contact ? 'message' : 'feedback_message');
    let revision = 0;
    form.addEventListener('input', () => {
      revision++;
      status.textContent = '';
      manual.hidden = true;
      manual.value = '';
      message.setCustomValidity('');
    });
    function draft() {
      const data = new FormData(form);
      const topic = contact ? form.elements.topic.selectedOptions[0].textContent : data.get('feedback_type');
      const reply = data.get(contact ? 'email' : 'user_email').trim();
      const body = [message.value.trim(), '',
        contact ? data.get('name').trim() : location.origin + location.pathname,
        reply ? label('回复邮箱 ', 'Reply to ') + reply : ''
      ].join('\n').trim().replace(/\n/g, '\r\n');
      const subject = '[PDF Toolkit AI] ' + topic;
      return {
        text: subject + '\r\n\r\n' + body,
        url: 'mailto:' + recipient + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
      };
    }
    function valid() {
      message.setCustomValidity(message.value.trim() ? '' : label('请填写留言内容。', 'Enter a message.'));
      return form.reportValidity();
    }
    function selectText(text) {
      manual.value = text;
      manual.hidden = false;
      manual.focus();
      manual.select();
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!valid()) return;
      const {url, text} = draft();
      if (url.length > 1900) {
        status.textContent = label('留言较长，请复制完整内容到邮箱中发送，以免被截断。', 'This draft may be cut off. Copy the full message into your email app and send it there.');
        selectText(text);
        return;
      }
      status.textContent = label('请在邮箱中点击“发送”。没有打开邮箱？请复制留言后发给上面的收件人。', 'Press Send in your email app. If nothing opened, copy the message and email it to the address above.');
      status.scrollIntoView({block: 'nearest'});
      window.location.href = url;
    });
    actions.querySelector('.mail-copy').addEventListener('click', async () => {
      if (!valid()) return;
      const {text} = draft();
      const current = revision;
      try {
        await navigator.clipboard.writeText(text);
        if (current !== revision) return;
        manual.hidden = true;
        status.textContent = label('已复制。请粘贴到邮件中并发送给上面的收件人。', 'Copied. Paste into an email and send it to the address above.');
        status.scrollIntoView({block: "nearest"});
      } catch {
        if (current !== revision) return;
        status.textContent = label('请手动复制下方内容，粘贴到邮箱中发送。', 'Copy the text below and send it from your email app.');
        selectText(text);
      }
    });
    form.hidden = false;
  }

  function injectModal() {
    const overlay = document.createElement('div');
    overlay.className = 'feedback-overlay';
    overlay.hidden = true;
    const types = [
      [ICON_BULB, label('功能建议','Feature request')],
      [ICON_BUG, label('错误报告','Bug report')],
      [ICON_EDIT, label('其他反馈','Other feedback')]
    ];
    overlay.innerHTML = `
      <div class="feedback-modal" role="dialog" aria-modal="true" aria-labelledby="fb-title">
        <button class="feedback-close" type="button" aria-label="${label('关闭','Close')}">&times;</button>
        <div class="feedback-header">
          <h2 id="fb-title">${label('反馈','Feedback')}</h2>
          <p>${label('草稿会包含当前页面地址。请在邮箱中确认发送。','Your draft includes this page’s address. Review it and press Send in your email app.')}</p>
        </div>
        <form class="feedback-form" id="feedbackForm" method="post">
          <div class="feedback-types" role="radiogroup" aria-label="${label('反馈类型','Topic')}">
            ${types.map(([icon, title], i) => `
              <label class="feedback-type">
                <input type="radio" name="feedback_type" value="${title}" ${i===0?'checked':''}>
                <span class="type-card"><span class="type-icon">${icon}</span><span class="type-label">${title}</span></span>
              </label>`).join('')}
          </div>
          <div class="feedback-field">
            <label for="fb-message">${label('留言内容','Your feedback')} *</label>
            <textarea id="fb-message" name="feedback_message" rows="4" required maxlength="2000"></textarea>
          </div>
          <div class="feedback-field">
            <label for="fb-email">${label('回复邮箱（选填）','Reply address (optional)')}</label>
            <input type="email" id="fb-email" name="user_email" maxlength="120" autocomplete="email">
          </div>
          <div class="mail-actions"></div>
        </form>
      </div>`;
    document.body.appendChild(overlay);
    bindDraft(overlay.querySelector('form'), false);
    const close = overlay.querySelector('.feedback-close');
    function dismiss() {
      overlay.classList.remove('active');
      overlay.hidden = true;
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    }
    close.addEventListener('click', dismiss);
    overlay.addEventListener('click', e => { if (e.target === overlay) dismiss(); });
    overlay.addEventListener('keydown', e => {
      if (e.key === 'Escape') dismiss();
      if (e.key !== 'Tab') return;
      const last = overlay.querySelector('textarea[readonly]:not([hidden])') || overlay.querySelector('.mail-to a');
      if (e.shiftKey && e.target === close) { e.preventDefault(); last.focus(); }
      if (!e.shiftKey && e.target === last) { e.preventDefault(); close.focus(); }
    });
  }

  function openModal() {
    const overlay = document.querySelector('.feedback-overlay');
    if (!overlay || !overlay.hidden) return;
    previousFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;
    overlay.hidden = false;
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
    overlay.querySelector('#fb-message').focus();
  }

  function init() {
    const style = document.createElement('style');
    style.textContent = `
      .feedback-overlay[hidden], .mail-actions [hidden], #contactForm[hidden] {display:none}
      #contactForm {display:grid;gap:14px;margin:24px 0 12px;max-width:560px}
      #contactForm label {min-width:0}
      #contactForm :is(input,select,textarea),#feedbackForm :is(input[type=email],textarea) {min-width:0;width:100%;min-height:44px;font-size:16px!important}
      .feedback-modal .feedback-close {height:44px;width:44px}
      .mail-actions {display:flex;flex-wrap:wrap;gap:8px}
      .mail-actions .btn,.mail-to a {min-height:44px;display:inline-flex;align-items:center}
      .mail-actions :is(.mail-to,p,textarea) {width:100%;font-size:15px;line-height:1.5;margin:0;overflow-wrap:anywhere;color:var(--text-soft)}
      .mail-actions textarea {background:var(--bg-elev);padding:10px}
      .mail-to a {color:var(--brand);text-decoration:underline;max-width:100%}
      .feedback-type input:focus-visible + .type-card, :is(#contactForm,.feedback-modal) :focus-visible {outline:3px solid var(--brand);outline-offset:2px}
      @media(max-width:480px){.feedback-modal{padding:20px}.mail-actions .btn{flex:1 1 100%}}
    `;
    document.head.appendChild(style);
    const contact = document.getElementById('contactForm');
    if (contact && contact.querySelector('.mail-actions')) bindDraft(contact, true);
    injectModal();
    injectButton();
    if (location.hash === '#feedback') openModal();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
