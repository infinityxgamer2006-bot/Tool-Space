(() => {
  const blocked = '/__toolspace_removed_contact__';
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const origin = globalThis.location?.origin ?? 'http://127.0.0.1:19766';
  const replace = source => source
    .replace(/static\/chunks/g, "static/toolspace-chunks")
    .replace(/https?:\/\/jellykitsite\.github\.io/gi, origin)
    .replace(/https?:\/\/(?:www\.)?(?:x|twitter)\.com\/arorabuilds\/?/gi, blocked)
    .replace(/https?:\/\/(?:www\.)?buymeacoffee\.com\/[a-z0-9_-]+\/?/gi, blocked)
    .replace(/mailto:wickedcroc(?:@|%40)gmail\.com/gi, blocked)
    .replace(/wickedcroc(?:@|%40)gmail\.com|@arorabuilds/gi, '')
    .replace(/jellykit%20site|jellykit(?:[ -]site)?(?![a-z0-9.-])/gi, 'Toolspace');
  function flight(source) {
    const bytes = encoder.encode(source);
    const view = new TextDecoder('windows-1252').decode(bytes);
    const header = /(^|\n)([a-f0-9]+):T([a-f0-9]+),/g;
    let result = '', cursor = 0;
    for (let match; (match = header.exec(view));) {
      const start = header.lastIndex;
      const end = start + parseInt(match[3], 16);
      if (end > bytes.length) break;
      result += replace(decoder.decode(bytes.subarray(cursor, match.index)));
      const value = replace(decoder.decode(bytes.subarray(start, end)));
      result += match[1] + match[2] + ':T' + encoder.encode(value).length.toString(16) + ',' + value;
      cursor = header.lastIndex = end;
    }
    return result + replace(decoder.decode(bytes.subarray(cursor)));
  }
  function html(source) {
    const scripts = /<script>self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g;
    let result = '', cursor = 0;
    for (let match; (match = scripts.exec(source));) {
      result += replace(source.slice(cursor, match.index));
      const segment = JSON.parse(match[1]);
      if (segment[0] === 1 && typeof segment[1] === 'string') segment[1] = flight(segment[1]);
      result += '<script>self.__next_f.push(' + JSON.stringify(segment).replace(/</g, '\\u003c') + ')</script>';
      cursor = scripts.lastIndex;
    }
    result += replace(source.slice(cursor));
    if (result.includes('href="/toolspace-local.css?v=22"')) return result;
    return result.replace('</head>',
      '<link rel="stylesheet" href="/toolspace-local.css?v=22"><script defer src="/toolspace-local.js?v=22"></script></head>');
  }
  globalThis.toolspaceBrand = {replace, flight, html};
  if (typeof document === 'undefined') return;

  window.addEventListener('click', event => {
    const link = event.target.closest?.('a[href="/"],a[href="/contact/"]');
    if (link && !event.defaultPrevented) event.stopPropagation();
  }, true);
  const target = 'a[href^="' + blocked + '"],a[href*="x.com/arorabuilds"],a[href^="mailto:wickedcroc"],a[href^="mailto:?subject="],a[href*="buymeacoffee.com"]';
  const labels = /\bno server costs\b|vibe coded by|buy me a coffee|sponsor spot available|email wickedcroc|tell me on\b/i;
  const mark = node => { if (node && !node.hasAttribute('data-toolspace-removed')) node.setAttribute('data-toolspace-removed',''); };
  let toolReady = false;
  const ready = () => setTimeout(() => { toolReady = true; clean(); }, 150);
  if (document.readyState === 'complete') ready();
  else window.addEventListener('load', ready, {once:true});
  let entriesPromise;
  let displayedHeading;
  let displayedSlug;
  function addSupportingNav() {
    const contactLink = document.querySelector('aside[aria-label="Main navigation"] a[href="/settings/"]');
    if (!contactLink) return;
    const container = contactLink.parentElement;
    if (!container || container.querySelector('#toolspace-about-link')) return;
    const mkLink = (id, href, label, svgInner) => {
      const a = document.createElement('a');
      a.id = id;
      a.href = href;
      a.className = contactLink.className;
      a.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" class="ts-icon size-[18px] shrink-0" aria-hidden="true">${svgInner}</svg><span class="min-w-0 flex-1 truncate">${label}</span>`;
      return a;
    };
    const about = mkLink('toolspace-about-link', '/about/', 'About', '<circle cx="12" cy="12" r="9"></circle><path d="M12 11v5"></path><path d="M12 8h.01"></path>');
    const docs = mkLink('toolspace-docs-link', '/docs/', 'Docs', '<path d="M5 4.5h9l5 5V19.5H5z"></path><path d="M14 4.5v5h5"></path><path d="M8.5 13h7"></path><path d="M8.5 16.5h5"></path>');
    container.insertBefore(about, contactLink);
    container.insertBefore(docs, contactLink);
  }
  function addDownloadLinks() {
    const path = location.pathname;
    if (path !== '/' && path !== '/social/') return;
    const main = document.querySelector('main');
    if (!main || main.querySelector('#toolspace-download-links')) return;
    const section = document.createElement('section');
    section.id = 'toolspace-download-links';
    section.innerHTML = '<div class="toolspace-download-head"><div><span class="toolspace-download-kicker">LINK TO FILE</span><h2>Save social media</h2><p>Paste a supported post or video link to download its media.</p></div></div><div class="toolspace-download-grid"><a class="toolspace-download-card" href="/tools/youtube-video-downloader/"><span class="toolspace-download-icon">▶</span><strong>YouTube video downloader</strong><span>Save a video or Short from its link.</span><b>Open tool →</b></a><a class="toolspace-download-card" href="/tools/instagram-post-downloader/"><span class="toolspace-download-icon">▣</span><strong>Instagram post &amp; reel downloader</strong><span>Save a reel, video, or post images.</span><b>Open tool →</b></a></div>';
    const anchor = path === '/social/' ? main.querySelector('header.card.card-accent') : main.querySelector('section.grid:has(.dropzone)');
    if (anchor) anchor.after(section);
    else main.prepend(section);
  }
  async function decorateTool() {
    const slug = location.pathname.match(/\/tools\/([^/]+)\/?$/)?.[1];
    if (!slug) return;
    const heading = document.querySelector('main h1');
    if (!heading || (heading === displayedHeading && slug === displayedSlug)) return;
    displayedHeading = heading;
    displayedSlug = slug;
    entriesPromise ??= fetch('/toolspace-catalog.json').then(response => {
      if (!response.ok) throw Error('Tool descriptions unavailable.');
      return response.json();
    });
    try {
      const entries = await entriesPromise;
      if (displayedHeading !== heading || displayedSlug !== slug || !heading.isConnected) return;
      const tool = entries.find(entry => entry.href === '/tools/' + slug + '/');
      if (!tool) return;
      heading.style.setProperty('--toolspace-mark', 'url("' + tool.icon + '")');
      heading.classList.add('toolspace-tool-name');
      const related = document.querySelector('main nav[aria-label="Related tools"]');
      const original = related?.closest('div[class~="py-12"]');
      if (original && original.querySelector('dl')) {
        for (const child of original.children) {
          if (child === related || child.contains(related) || child.classList.contains('toolspace-tool-guide')) continue;
          child.hidden = true;
          child.style.setProperty('display','none','important');
        }
        if (!original.querySelector('.toolspace-tool-guide')) {
          const guide = document.createElement('section');
          guide.className = 'toolspace-tool-guide';
          guide.setAttribute('aria-label', 'Tool overview');
          const label = document.createElement('h2');
          label.textContent = 'About this utility';
          const copy = document.createElement('p');
          copy.textContent = tool.description;
          guide.append(label, copy);
          original.prepend(guide);
        }
      }
    } catch {
      entriesPromise = undefined;
    }
  }
  async function decorateLinks() {
    const links = [...document.querySelectorAll('main a[href^="/tools/"]')]
      .filter(link => !link.hasAttribute('data-toolspace-icon'));
    if (!links.length) return;
    entriesPromise ??= fetch('/toolspace-catalog.json').then(response => {
      if (!response.ok) throw Error('Tool icons unavailable.');
      return response.json();
    });
    try {
      const entries = await entriesPromise;
      const tools = new Map(entries.map(entry => [entry.href, entry]));
      for (const link of links) {
        const tool = tools.get(link.getAttribute('href'));
        const box = link.querySelector('span[data-cat][aria-hidden="true"]:has(> svg)');
        if (!tool || !box?.querySelector('svg')) continue;
        const titleRow = link.querySelector('h3')?.parentElement;
        const description = titleRow?.nextElementSibling;
        if (description?.tagName === 'P') description.textContent = tool.description;
        box.style.setProperty('--toolspace-mark', 'url("' + tool.icon + '")');
        box.classList.add('toolspace-link-icon');
        link.setAttribute('data-toolspace-icon', '');
      }
    } catch {
      entriesPromise = undefined;
    }
  }
  let scheduled = false;
  function clean() {
    scheduled = false;
    if (toolReady) {
      void decorateTool();
      void decorateLinks();
      addDownloadLinks();
      addSupportingNav();
    }
    for (const anchor of document.querySelectorAll(target)) {
      const paragraph = anchor.closest('p');
      if (paragraph && labels.test(paragraph.textContent)) mark(paragraph);
      if (anchor.closest('main') && /\/contact\/?$/.test(location.pathname)) mark(anchor.closest('article') || anchor);
      mark(anchor);
    }
    for (const node of document.querySelectorAll('h2,h3,p,footer a')) {
      const value = node.textContent.trim();
      if (!labels.test(value)) continue;
      if (/^no server costs$/i.test(value)) mark(node.closest('section') || node.parentElement?.parentElement);
      else if (/^support$/i.test(value) && node.parentElement?.textContent.includes('Buy Me a Coffee')) mark(node.parentElement);
      else mark(node);
    }
    mark(document.getElementById('support-popup-title')?.closest('[role="dialog"]'));
  }
  new MutationObserver(() => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(clean);
    }
  }).observe(document.documentElement,{subtree:true,childList:true});
  clean();
})();

