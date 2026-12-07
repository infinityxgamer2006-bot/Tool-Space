const items = [];
function textTool(id, name, group, description, run, extension = 'txt', fields = []) {
  items.push({id, name, group, description, run, extension, fields: [['text', 'Input', 'textarea'], ...fields]});
}
const encode = s => new TextEncoder().encode(s);
const decode = s => new TextDecoder('utf-8', {fatal:true}).decode(s);
textTool('json-format','JSON Formatter','Data','Validate and indent JSON.', ({text}) => JSON.stringify(JSON.parse(text), null, 2), 'json');
textTool('json-minify','JSON Minifier','Data','Remove whitespace from JSON.', ({text}) => JSON.stringify(JSON.parse(text)), 'json');
textTool('csv-json','CSV to JSON','Data','Convert a CSV with a header row into JSON.', ({text}) => {
  const rows = parseCsv(text);
  const headers = rows.shift();
  if (!headers || headers.some(key => !key) || new Set(headers).size !== headers.length)
    throw new Error('Use a header row with unique, non-empty column names.');
  return JSON.stringify(rows.map((row, index) => {
    if (row.length !== headers.length) throw new Error('CSV record ' + (index + 2) + ' has the wrong number of columns.');
    return Object.fromEntries(headers.map((key, i) => [key, row[i]]));
  }), null, 2);
}, 'json');
textTool('json-csv','JSON to CSV','Data','Convert an array of objects into a CSV.', ({text}) => {
  const rows = JSON.parse(text);
  if (!Array.isArray(rows) || !rows.length || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row)))
    throw new Error('Enter a non-empty JSON array of objects.');
  const headers = [...new Set(rows.flatMap(Object.keys))];
  if (!headers.length) throw new Error('Include at least one field.');
  const escape = value => {
    const plain = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
    return /[,"\r\n]/.test(plain) ? '"' + plain.replaceAll('"', '""') + '"' : plain;
  };
  return [headers, ...rows.map(row => headers.map(key => Object.hasOwn(row,key) ? row[key] : ''))]
    .map(row => row.map(escape).join(',')).join('\r\n');
}, 'csv');
function parseCsv(input) {
  const source = input.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], value = '', quoted = false, closed = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i+1] === '"') { value += '"'; i++; }
      else if (ch === '"') { quoted = false; closed = true; }
      else value += ch;
    } else if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(value); value = ''; closed = false;
      if (ch !== ',') {
        rows.push(row); row = [];
        if (ch === '\r' && source[i+1] === '\n') i++;
      }
    } else if (closed || (ch === '"' && value)) {
      throw new Error('Unexpected character in a CSV field.');
    } else if (ch === '"') quoted = true;
    else value += ch;
  }
  if (quoted) throw new Error('A CSV field has an unclosed quote.');
  if (row.length || value || closed) rows.push([...row, value]);
  return rows;
}
textTool('word-count','Word Counter','Text','Count words, characters, and lines.', ({text}) => {
  const count = [...new Intl.Segmenter(undefined, {granularity:'word'}).segment(text)].filter(word => word.isWordLike).length;
  return 'Words: ' + count + '\nCharacters: ' + [...text].length + '\nLines: ' + (text ? text.split(/\r\n|\r|\n/).length : 0);
});
textTool('case','Case Converter','Text','Switch text to uppercase or lowercase.', ({text, mode}) => mode === 'Uppercase' ? text.toUpperCase() : text.toLowerCase(), 'txt', [['mode','Case',['Uppercase','Lowercase']]]);
textTool('sort-lines','Sort Lines','Text','Sort lines with natural number ordering.', ({text}) => text.split(/\r\n|\r|\n/).sort(new Intl.Collator(undefined,{numeric:true}).compare).join('\n'));
textTool('unique-lines','Remove Duplicate Lines','Text','Keep the first occurrence of each line.', ({text}) => [...new Set(text.split(/\r\n|\r|\n/))].join('\n'));
textTool('replace','Find and Replace','Text','Replace every occurrence of a literal phrase.', ({text, needle, replacement}) => {
  if (!needle) throw new Error('Enter text to find.');
  return text.replaceAll(needle, () => replacement);
}, 'txt', [['needle','Find','text'],['replacement','Replace with','text']]);
textTool('base64-encode','Base64 Encoder','Developer','Encode UTF-8 text as Base64.', ({text}) => {
  let bytes = '';
  for (const byte of encode(text)) bytes += String.fromCharCode(byte);
  return btoa(bytes);
});
textTool('base64-decode','Base64 Decoder','Developer','Decode Base64 into UTF-8 text.', ({text}) => decode(Uint8Array.from(atob(text), ch => ch.charCodeAt(0))));
textTool('url-encode','URL Encoder','Developer','Percent-encode a URL component.', ({text}) => encodeURIComponent(text));
textTool('url-decode','URL Decoder','Developer','Decode percent-encoded URL text.', ({text}) => decodeURIComponent(text));
textTool('sha256','SHA-256 Hash','Developer','Calculate the SHA-256 digest of text.', async ({text}) => [...new Uint8Array(await crypto.subtle.digest('SHA-256',encode(text)))].map(byte => byte.toString(16).padStart(2,'0')).join(''));
textTool('uuid','UUID Generator','Developer','Generate random version 4 UUIDs.', ({count}) => {
  const size = Number(count);
  if (!Number.isInteger(size) || size < 1 || size > 100) throw new Error('Enter a count from 1 to 100.');
  return Array.from({length:size}, () => crypto.randomUUID()).join('\n');
});
items.at(-1).fields = [['count','How many?','number','1']];
textTool('timestamp','Unix Time Converter','Utilities','Convert epoch seconds to UTC or an ISO date with a time zone to epoch seconds.', ({text}) => {
  const input = text.trim();
  if (/^-?\d+(\.\d+)?$/.test(input)) return new Date(Number(input)*1000).toISOString();
  if (!/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(input)) throw new Error('Use epoch seconds or an ISO timestamp ending with Z or a UTC offset.');
  const time = Date.parse(input);
  if (!Number.isFinite(time)) throw new Error('Enter a valid ISO timestamp.');
  return String(time/1000);
});
function fileTool(id, name, group, description, accept, fields, run, multiple = false) {
  items.push({id, name, group, description, files:{accept,multiple}, fields, run});
}
async function imageResult(file, format, width, quality, edit = {}) {
  const bitmap = await createImageBitmap(file);
  try {
    const left = Number(edit.left || 0), top = Number(edit.top || 0);
    const cropWidth = Number(edit.cropWidth || bitmap.width - left);
    const cropHeight = Number(edit.cropHeight || bitmap.height - top);
    if (![left, top, cropWidth, cropHeight].every(Number.isInteger) ||
        left < 0 || top < 0 || cropWidth < 1 || cropHeight < 1 ||
        left + cropWidth > bitmap.width || top + cropHeight > bitmap.height)
      throw new Error('The crop must fit within the source image.');
    const turn = Number(edit.rotation || 0);
    const target = width ? Number(width) : cropWidth;
    const height = Math.max(1, Math.round(target * cropHeight / cropWidth));
    if (!Number.isInteger(target) || target < 1 || target > 8192 || height > 8192 || target * height > 32e6)
      throw new Error('The output must fit within 8,192 pixels per side and 32 megapixels.');
    const canvas = document.createElement('canvas');
    const sideways = turn === 90 || turn === 270;
    canvas.width = sideways ? height : target;
    canvas.height = sideways ? target : height;
    const context = canvas.getContext('2d');
    if (format === 'JPEG') {
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(turn * Math.PI / 180);
    context.scale(edit.flip === 'Horizontal' ? -1 : 1, edit.flip === 'Vertical' ? -1 : 1);
    context.drawImage(bitmap, left, top, cropWidth, cropHeight, -target / 2, -height / 2, target, height);
    const type = 'image/' + format.toLowerCase();
    const blob = await new Promise(resolve => canvas.toBlob(resolve,type,quality));
    if (!blob || blob.type !== type) throw new Error('Your browser could not encode this image format.');
    return {blob,name:'toolspace.' + format.toLowerCase()};
  } finally { bitmap.close(); }
}
const modes = ['format','Output format',['PNG','JPEG','WebP']];
fileTool('image-convert','Image Converter','Images','Convert a still image to PNG, JPEG, or WebP.','image/*',[modes], ({files,format}) => imageResult(files[0],format));
fileTool('image-resize','Image Resizer','Images','Set a new width while preserving the aspect ratio.','image/*',[['width','Width in pixels','number','800'],modes], ({files,format,width}) => imageResult(files[0],format,width));
fileTool('image-compress','Image Compressor','Images','Adjust the JPEG or WebP quality level.','image/*',[['format','Output format',['JPEG','WebP']],['quality','Quality from 1 to 100','number','75']], ({files,format,quality}) => {
  if (!Number.isInteger(+quality) || +quality < 1 || +quality > 100) throw new Error('Enter a quality from 1 to 100.');
  return imageResult(files[0],format,null,Number(quality)/100);
});
fileTool('file-hash','File Hash','Files','Get the SHA-256 checksum of any file.','',[], async ({files}) => [...new Uint8Array(await crypto.subtle.digest('SHA-256',await files[0].arrayBuffer()))].map(byte => byte.toString(16).padStart(2,'0')).join(''));
let pdfReady;
function pdfLibrary() {
  pdfReady ??= new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = './vendor/pdf-lib.js';
    script.onload = () => resolve(window.PDFLib);
    script.onerror = () => { pdfReady = undefined; script.remove(); reject(new Error('The PDF library could not load.')); };
    document.head.append(script);
  });
  return pdfReady;
}
async function processPdf(files, select, name, angle) {
  const {PDFDocument, degrees} = await pdfLibrary();
  const output = await PDFDocument.create();
  for (const file of files) {
    const pdf = await PDFDocument.load(await file.arrayBuffer());
    const pages = await output.copyPages(pdf, select ? select(pdf.getPageCount()) : pdf.getPageIndices());
    for (const page of pages) {
      if (angle) page.setRotation(degrees((page.getRotation().angle + angle) % 360));
      output.addPage(page);
    }
  }
  return {blob:new Blob([await output.save()],{type:'application/pdf'}), name};
}
fileTool('pdf-merge','Merge PDFs','PDF','Combine several PDFs in the order shown.','.pdf,application/pdf',[], ({files}) => {
  if (files.length < 2) throw new Error('Choose at least two PDFs.');
  return processPdf(files,null,'merged.pdf');
}, true);
fileTool('pdf-extract','Extract PDF Pages','PDF','Save only the selected pages in a new PDF.','.pdf,application/pdf',[['pages','Pages, e.g. 2, 5–7','text']], ({files,pages}) => processPdf(files, count => pages.split(',').flatMap(part => {
  const match = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/.exec(part);
  if (!match) throw new Error('Use page numbers or ranges, such as 2, 5–7.');
  const start = Number(match[1]), end = Number(match[2] ?? start);
  if (start < 1 || end < start || end > count) throw new Error('Page numbers must be between 1 and ' + count + '.');
  return Array.from({length:end-start+1}, (_,i) => start+i-1);
}), 'extracted.pdf'));
fileTool('pdf-rotate','Rotate PDF','PDF','Rotate every page clockwise.','.pdf,application/pdf',[['angle','Rotation',['90','180','270']]], ({files,angle}) => processPdf(files,null,'rotated.pdf',Number(angle)));
fileTool('image-crop','Image Crop, Rotate & Flip','Images',
  'Crop a still image by pixel coordinates, then flip or rotate it. Leave width or height blank to keep the remaining area.',
  'image/*', [
    ['left','Left in pixels','number','0'],
    ['top','Top in pixels','number','0'],
    ['cropWidth','Crop width in pixels','number'],
    ['cropHeight','Crop height in pixels','number'],
    ['rotation','Clockwise rotation',['0','90','180','270']],
    ['flip','Flip before rotating',['None','Horizontal','Vertical']],
    modes
  ], ({files,format,...edit}) => imageResult(files[0],format,null,undefined,edit));

fileTool('images-pdf','Images to PDF','PDF',
  'Combine JPEG and PNG images into a single PDF, one image per page.',
  '.jpg,.jpeg,.png,image/jpeg,image/png', [], async ({files}) => {
    const {PDFDocument} = await pdfLibrary();
    const pdf = await PDFDocument.create();
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
      const image = await (jpeg ? pdf.embedJpg(bytes) : pdf.embedPng(bytes));
      const ratio = Math.min(1, 792 / Math.max(image.width, image.height));
      const width = image.width * ratio, height = image.height * ratio;
      pdf.addPage([width,height]).drawImage(image,{x:0,y:0,width,height});
    }
    return {blob:new Blob([await pdf.save()],{type:'application/pdf'}), name:'images.pdf'};
  }, true);

fileTool('pdf-organize','Organize PDF','PDF',
  'Reorder or remove pages before saving a new PDF.',
  '.pdf,application/pdf', [], ({files,pageOrder}) => {
    if (!pageOrder?.length) throw new Error('Keep at least one page.');
    return processPdf(files, () => pageOrder, 'organized.pdf');
  });
items.at(-1).loadPageCount = async file => {
  const {PDFDocument} = await pdfLibrary();
  return (await PDFDocument.load(await file.arrayBuffer())).getPageCount();
};

export {items};

