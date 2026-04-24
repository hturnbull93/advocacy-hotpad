import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const data = JSON.parse(readFileSync(join(root, 'links.json'), 'utf-8'));
const css = readFileSync(join(root, 'src', 'style.css'), 'utf-8');

const { site, links } = data;

// Sort newest first
const sorted = [...links].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));

function esc(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolvedTitle(link) {
  return link.override?.title ?? link.fetched?.title ?? link.url;
}

function resolvedDescription(link) {
  return link.override?.description ?? link.fetched?.description ?? '';
}

function hostname(url) {
  try { return new URL(url).hostname; } catch { return url; }
}

function linkCard(link) {
  const title = resolvedTitle(link);
  const desc = resolvedDescription(link);
  const type = link.type || 'other';
  return `
    <div class="link-card" data-modal="${esc(link.id)}">
      <div class="link-card-body">
        <div class="link-card-meta">
          <span class="badge badge-${esc(type)}">${esc(type)}</span>
        </div>
        <span class="link-card-title">${esc(title)}</span>
        ${desc ? `<p class="link-card-description">${esc(desc)}</p>` : ''}
        <p class="link-card-url">${esc(hostname(link.url))}</p>
      </div>
      <div class="link-qr" data-url="${esc(link.url)}" data-size="112"></div>
    </div>`;
}

function linkModal(link) {
  const title = resolvedTitle(link);
  const desc = resolvedDescription(link);
  const type = link.type || 'other';
  return `
    <div class="modal-backdrop" id="modal-${esc(link.id)}">
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-badge"><span class="badge badge-${esc(type)}">${esc(type)}</span></div>
        <h2 class="modal-title">${esc(title)}</h2>
        ${desc ? `<p class="modal-description">${esc(desc)}</p>` : ''}
        <a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">
          <div class="modal-qr" data-url="${esc(link.url)}" data-size="240"></div>
        </a>
      </div>
    </div>`;
}

const cardsHtml = sorted.length > 0
  ? `<div class="links-list">${sorted.map(linkCard).join('\n')}</div>`
  : `<div class="empty-state">No links yet. Run <code>npm run add &lt;url&gt;</code> to add one.</div>`;

const modalsHtml = sorted.map(linkModal).join('\n');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(site.title)}</title>
  <meta name="description" content="${esc(site.description)}">
  <meta property="og:title" content="${esc(site.title)}">
  <meta property="og:description" content="${esc(site.description)}">
  <meta property="og:url" content="${esc(site.url)}">
  <style>${css}</style>
</head>
<body>
  <div class="container">
    <header class="site-header">
      <h1>${esc(site.title)}</h1>
      <p>${esc(site.description)}</p>
    </header>

    <div class="site-qr-section">
      <p class="site-qr-label">Scan to open on your phone</p>
      <div class="site-qr" data-url="${esc(site.url)}" data-size="200"></div>
    </div>

    ${cardsHtml}
  </div>

  ${modalsHtml}

  <script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"></script>
  <script>
    // Render all QR codes
    document.querySelectorAll('[data-url]').forEach(function(el) {
      var size = parseInt(el.dataset.size, 10) || 128;
      new QRCode(el, {
        text: el.dataset.url,
        width: size,
        height: size,
        colorDark: '#000000',
        colorLight: '#ffffff'
      });
    });

    // Card click → open modal
    document.querySelectorAll('.link-card[data-modal]').forEach(function(card) {
      card.addEventListener('click', function(e) {
        // Don't intercept clicks on the visit link inside the modal
        if (e.target.closest('a')) return;
        var modal = document.getElementById('modal-' + card.dataset.modal);
        if (modal) modal.classList.add('open');
      });
    });

    // Close modal on any click except the QR code link
    document.querySelectorAll('.modal-backdrop').forEach(function(backdrop) {
      backdrop.addEventListener('click', function(e) {
        if (!e.target.closest('.modal-qr')) backdrop.classList.remove('open');
      });
    });

    // Close on Escape
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach(function(m) {
          m.classList.remove('open');
        });
      }
    });
  </script>
</body>
</html>`;

mkdirSync(join(root, 'site'), { recursive: true });
writeFileSync(join(root, 'site', 'index.html'), html, 'utf-8');
console.log(`Built site/index.html (${sorted.length} link${sorted.length !== 1 ? 's' : ''})`);
