importScripts('./pdf-merge/pdf-lib-1.17.1.min.js');
self.onmessage = async ({data: file}) => {
  try {
    const pdf = await PDFLib.PDFDocument.load(await file.arrayBuffer(), {updateMetadata: false});
    self.postMessage(pdf.getPageCount());
  } catch { self.postMessage(null); }
};
