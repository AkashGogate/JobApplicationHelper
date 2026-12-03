const path = require('path');
const fs   = require('fs');
const puppeteer = require('puppeteer');

const OUTPUT_DIR = path.join(__dirname, '../../vault/outputs');

function slugify(str) {
  return str.replace(/[^a-zA-Z0-9\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40);
}

function mdToHtml(md) {
  return md
    .replace(/^# (.+)$/gm,   '<h1>$1</h1>')
    .replace(/^## (.+)$/gm,  '<h2>$1</h2>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g,     '<em>$1</em>')
    .replace(/^- (.+)$/gm,  '<li>$1</li>')
    .replace(/((?:<li>[\s\S]+?<\/li>\n?)+)/g, '<ul>$1</ul>')
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/^(<[hup])/gm, '$1')
    .replace(/([^>])\n/g, '$1<br>');
}

async function compilePdf({ markdown, companyName, roleTitle }) {
  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const date     = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const filename = `${slugify(companyName)}_${slugify(roleTitle)}_${date}_Tailored.pdf`;
  const outPath  = path.join(OUTPUT_DIR, filename);

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  @page { size: Letter; margin: 0.5in; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 10px; line-height: 1.45;
         color: #1e293b; overflow: hidden; }
  h1 { font-size: 18px; margin-bottom: 4px; }
  h2 { font-size: 12px; margin: 10px 0 3px; border-bottom: 1px solid #334155;
       padding-bottom: 2px; text-transform: uppercase; letter-spacing: .05em; }
  h3 { font-size: 11px; margin: 6px 0 2px; }
  ul { margin: 2px 0 6px 14px; }
  li { margin-bottom: 1px; }
  p  { margin: 3px 0; }
  strong { font-weight: 600; }
</style></head><body>${mdToHtml(markdown)}</body></html>`;

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await page.pdf({ path: outPath, format: 'Letter', printBackground: true });
  } finally {
    await browser.close();
  }

  return { outPath, filename };
}

module.exports = { compilePdf };
