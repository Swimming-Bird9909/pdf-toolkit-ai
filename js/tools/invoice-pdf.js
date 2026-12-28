/* ==========================================================================
   invoice-pdf.js — Generate PDF invoice from form data using pdf-lib
   ========================================================================== */
(function () {
  'use strict';

  const zh = document.documentElement.lang.startsWith('zh');
  const form = document.getElementById('invoiceForm');
  const btnReset = document.getElementById('btnReset');
  const itemsBody = document.getElementById('itemsBody');
  const addItem = document.getElementById('addItem');
  const subTotalEl = document.getElementById('subTotal');
  const discountAmtEl = document.getElementById('discountAmt');
  const taxAmtEl = document.getElementById('taxAmt');
  const grandTotalEl = document.getElementById('grandTotal');

  // Currencies
  const CURRENCY_SYMBOLS = { USD: '$', EUR: '€', GBP: '£', CNY: '¥', JPY: '¥' };

  function getCurrency() {
    const sel = form.currency.value;
    const code = sel.split(' ')[0];
    return { code, symbol: CURRENCY_SYMBOLS[code] || '$' };
  }

  const result = document.getElementById('result');
  const btnApproval = document.getElementById('btnApproval');
  const btnGenerate = document.getElementById('btnGenerate');
  const cents = value => Math.round((value + Number.EPSILON) * 100) / 100;
  let revision = 0;
  function recalc() {
    revision++;
    result.classList.remove('active');
    result.replaceChildren();
    const lines = itemsBody.querySelectorAll('tr');
    let sub = 0;
    lines.forEach((tr, index) => {
      tr.querySelectorAll('input, button').forEach((control,i) => {
        control.setAttribute('aria-label', (zh ? ['服务内容','数量','单价','删除明细'] : ['Description', 'Quantity', 'Unit price', 'Remove item'])[i] + ' ' + (index + 1));
      });
      tr.querySelector('button').disabled = lines.length === 1;
      const qty = parseFloat(tr.querySelector('input[name="qty[]"]').value) || 0;
      const price = parseFloat(tr.querySelector('input[name="price[]"]').value) || 0;
      const amt = cents(qty * price);
      tr.querySelector('.lineAmount').textContent = amt.toFixed(2);
      sub += amt;
    });
    const disc = parseFloat(form.discount.value) || 0;
    const taxRate = parseFloat(form.taxRate.value) || 0;
    const tax = cents((sub - disc) * (taxRate / 100));
    const total = sub - disc + tax;
    subTotalEl.textContent = sub.toFixed(2);
    discountAmtEl.textContent = (disc > 0 ? '-' : '') + disc.toFixed(2);
    taxAmtEl.textContent = tax.toFixed(2);
    grandTotalEl.textContent = getCurrency().code + ' ' + total.toFixed(2);
    form.discount.setCustomValidity(disc > cents(sub) ? (zh ? '折扣不可高于小计。' : 'Discount cannot exceed the subtotal.') : '');
  }


  form.addEventListener('input', recalc);

  itemsBody.addEventListener('click', (e) => {
    if (e.target.classList.contains('btn-row-del')) {
      const tr = e.target.closest('tr');
      if (itemsBody.querySelectorAll('tr').length > 1) tr.remove();
      recalc();
    }
  });

  addItem.addEventListener('click', () => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><input type="text" name="desc[]" placeholder="Service or product" required style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;background:var(--bg);color:var(--text);" /></td>
<td><input type="number" name="qty[]" min="0" step="0.01" value="1" required style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;background:var(--bg);color:var(--text);text-align:right;" /></td>
<td><input type="number" name="price[]" min="0" step="0.01" value="0" required style="width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;background:var(--bg);color:var(--text);text-align:right;" /></td>
<td class="lineAmount" style="text-align:right;padding:8px;font-weight:600;">0.00</td>
<td><button type="button" class="btn-row-del" style="background:transparent;border:none;color:var(--danger);cursor:pointer;font-size:18px;">×</button></td>`;
    itemsBody.appendChild(tr);
    recalc();
  });

  btnReset.addEventListener('click', () => location.reload());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const approval = !!btnApproval && e.submitter === btnApproval;
    const btnGen = approval ? btnApproval : btnGenerate;
    const previous = btnGen.textContent;
    const started = revision;
    btnGenerate.disabled = true;
    if (btnApproval) btnApproval.disabled = true;
    btnGen.innerHTML = '<span class="loader"></span> Generating…';
    document.getElementById('result').classList.remove('active');
    try {
      const { PDFDocument, StandardFonts, rgb } = window.PDFLib || await window.loadPdfLib();
      if (started !== revision) return;
      const doc = await PDFDocument.create();
      const page = doc.addPage([595.28, 841.89]); // A4
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
      const { symbol, code } = getCurrency();
      const money = (n) => symbol + n.toFixed(2);

      const x = 50;
      let y = 800;
      const drawText = (text, opts = {}) => {
        const { size = 11, bold = false, color = rgb(0.06, 0.09, 0.16), x: tx = x, y: ty = y } = opts;
        page.drawText(text, { x: tx, y: ty, size, font: bold ? fontBold : font, color });
      };

      function wrap(text, max, size) {
        const rows = [];
        for (const paragraph of text.split(/\r?\n/)) {
          let row = '';
          for (const letter of paragraph) {
            if (font.widthOfTextAtSize(row + letter, size) > max) {
              rows.push(row);
              row = '';
            }
            row += letter;
          }
          rows.push(row);
        }
        return rows;
      }
      const overflow = () => { throw new Error('layout'); };
      for (const field of [form.fromAddress,form.toAddress]) {
        if (wrap(field.value,490,9).length > 3) overflow();
      }
      if (fontBold.widthOfTextAtSize(form.invoiceNo.value,10)>92) overflow();
      for (const field of [form.fromName, form.toName, form.fromEmail, form.toEmail]) {
        if (fontBold.widthOfTextAtSize(field.value,10)>490) overflow();
      }
      drawText(approval ? 'CHANGE ORDER' : 'INVOICE', { size: 26, bold: true, color: rgb(0.39, 0.4, 0.95), y: y - 10 });
      y -= 50;

      // Invoice meta (right side)
      const metaX = 400;
      drawText(approval ? 'For approval only. This is not an invoice.' : 'Currency: ' + code, { y: y+11, size: 10 });
      drawText((approval ? 'Reference: ' : 'Invoice #: ') + (form.invoiceNo.value || ''), { x: metaX, y: y + 30, bold: true, size: 10 });
      drawText('Date: ' + (form.date.value || ''), { x: metaX, y: y + 15, size: 10 });
      if (!approval && form.dueDate.value) drawText('Due: ' + form.dueDate.value, { x: metaX, y: y, size: 10 });

      // From
      drawText('From:', { bold: true, size: 11, y: y - 10 });
      drawText(form.fromName.value, { y: y - 25, bold: true, size: 10 });
      if (form.fromEmail.value) drawText(form.fromEmail.value, { y: y - 40, size: 9, color: rgb(0.4, 0.4, 0.5) });
      if (form.fromAddress.value) {
        const addrLines = wrap(form.fromAddress.value,490,9);
        addrLines.forEach((line, i) => drawText(line, { y: y - 55 - i * 12, size: 9, color: rgb(0.4, 0.4, 0.5) }));
      }

      // To
      let toY = y - 90;
      drawText(approval ? 'Client:' : 'Bill To:', { bold: true, size: 11, y: toY });
      drawText(form.toName.value, { y: toY - 15, bold: true, size: 10 });
      if (form.toEmail.value) drawText(form.toEmail.value, { y: toY - 30, size: 9, color: rgb(0.4, 0.4, 0.5) });
      if (form.toAddress.value) {
        const addrLines = wrap(form.toAddress.value,490,9);
        addrLines.forEach((line, i) => drawText(line, { y: toY - 45 - i * 12, size: 9, color: rgb(0.4, 0.4, 0.5) }));
      }

      y = toY - 90;

      // Items table
      const tableX = 50;
      const descW = 280, qtyW = 60, priceW = 80, amountW = 80;
      const colQty = tableX + descW;
      const colPrice = colQty + qtyW;
      const colAmount = colPrice + priceW;

      // Header bg
      page.drawRectangle({ x: tableX - 4, y: y - 4, width: 500, height: 22, color: rgb(0.94, 0.95, 0.98) });
      drawText(approval ? 'Additional work' : 'Description', { x: tableX, y: y + 3, bold: true, size: 10 });
      drawText('Qty', { x: colQty, y: y + 3, bold: true, size: 10 });
      drawText('Unit price', { x: colPrice, y: y + 3, bold: true, size: 10 });
      drawText('Amount', { x: colAmount, y: y + 3, bold: true, size: 10 });
      y -= 22;

      const descs = form.querySelectorAll('input[name="desc[]"]');
      const qtys = form.querySelectorAll('input[name="qty[]"]');
      const prices = form.querySelectorAll('input[name="price[]"]');
      let sub = 0;
      for (let i = 0; i < descs.length; i++) {
        const desc = descs[i].value || '';
        const qty = parseFloat(qtys[i].value) || 0;
        const price = parseFloat(prices[i].value) || 0;
        const amt = cents(qty * price);
        sub += amt;
        const description = wrap(desc, 268, 9);
        description.forEach((part,k) => drawText(part,{ x:tableX, y:y-k*12, size:9 }));
        if (font.widthOfTextAtSize(qty.toString(),9)>55 ||
          font.widthOfTextAtSize(money(price),9)>75 || fontBold.widthOfTextAtSize(money(amt),9)>72) overflow();
        drawText(qty.toString(), { x: colQty, y: y, size: 9 });
        drawText(money(price), { x: colPrice, y: y, size: 9 });
        drawText(money(amt), { x: colAmount, y: y, size: 9, bold: true });
        y -= 18 + (description.length-1)*12;
        // Light separator
        page.drawLine({ start: { x: tableX, y: y + 8 }, end: { x: tableX + 492, y: y + 8 }, thickness: 0.5, color: rgb(0.9, 0.9, 0.92) });
      }

      y -= 10;
      const disc = parseFloat(form.discount.value) || 0;
      const taxRate = parseFloat(form.taxRate.value) || 0;
      const tax = cents((sub - disc) * (taxRate / 100));
      const total = sub - disc + tax;

      // Totals (right-aligned)
      const totalsX = 359;
      drawText('Subtotal:', { x: totalsX, y: y, size: 10, color: rgb(0.4, 0.4, 0.5) });
      drawText(money(sub), { x: colAmount, y: y, size: 10 });
      y -= 16;
      if (disc > 0) {
        drawText('Discount:', { x: totalsX, y: y, size: 10, color: rgb(0.4, 0.4, 0.5) });
        drawText('-' + money(disc), { x: colAmount, y: y, size: 10 });
        y -= 16;
      }
      if (taxRate > 0) {
        drawText('Tax (' + taxRate + '%):', { x: totalsX, y: y, size: 10, color: rgb(0.4, 0.4, 0.5) });
        drawText(money(tax), { x: colAmount, y: y, size: 10 });
        y -= 16;
      }
      // Total bar
      y -= 4;
      page.drawRectangle({ x: totalsX - 4, y: y - 4, width: 188, height: 22, color: rgb(0.39, 0.4, 0.95) });
      drawText('TOTAL ' + code + ':', { x: totalsX, y: y + 3, size: 11, bold: true, color: rgb(1, 1, 1) });
      drawText(money(total), { x: colAmount, y: y + 3, size: 12, bold: true, color: rgb(1, 1, 1) });
      y -= 30;

      // Notes
      if (form.notes.value) {
        y -= 10;
        drawText(approval ? 'Scope and delivery:' : 'Notes:', { y: y, bold: true, size: 10 });
        y -= 14;
        for (const part of wrap(form.notes.value,490,9)) {
          drawText(part,{size:9});
          y -= 12;
        }
      }
      if (y < (approval ? 143 : 46) || fontBold.widthOfTextAtSize(money(total),12)>74 ||
          font.widthOfTextAtSize(money(sub),10)>74 || taxRate>10000) overflow();

      if (approval) {
        drawText('I approve the extra work and total shown above.', { y: 125, bold: true });
        for (const [left, right, label] of [[50, 350, 'Client signature'], [380, 540, 'Date']]) {
          page.drawLine({ start:{x:left,y:74}, end:{x:right,y:74}, thickness:0.7 });
          drawText(label, { x:left, y:60, size:10 });
        }
      }

      drawText('Generated by PDF Toolkit AI · wezzik.com', { x: 50, y: 30, size: 8, color: rgb(0.6, 0.6, 0.7) });

      const bytes = await doc.save();
      if (started !== revision) return;
      window.showResult('#result', zh ? `
        <h4>${approval ? '英文追加费用确认单已生成' : '英文发票已生成'}</h4>
        <p>${code} ${money(total)}</p>
        <button type="button" class="btn btn-primary" id="dlBtn">下载文件</button>
        ${approval ? '<p>请先下载文件，再到填签页选择这份文件。系统不会自动传输。待客户同意后，返回此页开票。</p><a href="https://fillsign.wezzik.com/" target="_blank" rel="noopener noreferrer">打开填签页</a>' : ''}
      ` : `
        <h4>${approval ? 'Change order ready for approval' : 'Invoice ready'}</h4>
        <div class="result-meta">${code} ${money(total)} · ${window.fmtSize(bytes.byteLength)}</div>
        <button type="button" class="btn btn-primary" id="dlBtn">Download ${approval ? 'change order' : 'invoice'} PDF</button>
        ${approval ? '<p>Download first. Choose the saved PDF in Fill &amp; Sign, or send it to your client for approval. Nothing is transferred automatically. After approval, return to this tab to generate the invoice.</p><a target="_blank" rel="noopener noreferrer" href="https://fillsign.wezzik.com/">Open Fill &amp; Sign in a new tab</a>' : ''}
      `);
      document.getElementById('dlBtn').addEventListener('click', () => {
        window.downloadBlob(bytes, (approval ? 'change_order_' : 'invoice_') + (form.invoiceNo.value || 'new') + '.pdf', 'application/pdf');
      });
    } catch (err) {
      const message = err.message === 'layout' ? 'The details do not fit one page. Shorten long fields or split the items and try again.' :
        /encode/i.test(err.message) ? 'Use Latin characters for this template. No file has been created.' : 'Unable to create the PDF. Check your details and retry.';
      window.showResult('#result', zh ? '<h4>未生成文件</h4><p>请用英文填写，并确认内容可排在一页内。可缩短文字或拆分明细后重试。</p>' : '<h4>PDF not created</h4><p>' + message + '</p>');
    } finally {
      btnGenerate.disabled = false;
      if (btnApproval) btnApproval.disabled = false;
      btnGen.textContent = previous;
      if (result.classList.contains('active')) result.focus();
    }
  });

  // Initial calc
  recalc();
})();
