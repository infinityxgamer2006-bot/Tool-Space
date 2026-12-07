import {items} from './tools.mjs';

const $ = id => document.getElementById(id);
const search = $('search');
const form = $('tool-form');
let category = 'All';
let active, resultUrl, latestRun = 0;
let favorites = [];
try {
  const saved = JSON.parse(localStorage.getItem('toolspace-favorites'));
  if (Array.isArray(saved)) favorites = saved;
} catch { /* The catalog also works without storage. */ }

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function renderCatalog() {
  const filters = ['All', ...new Set(items.map(tool => tool.group)), 'Favorites'];
  $('filters').replaceChildren(...filters.map(name => {
    const button = element('button', name);
    button.setAttribute('aria-pressed', name === category);
    button.onclick = () => {
      category = name;
      renderCatalog();
      [...$('filters').children].find(node => node.textContent === name)?.focus();
    };
    return button;
  }));
  const query = search.value.trim().toLowerCase();
  const matches = items.filter(tool =>
    (category === 'All' || category === tool.group || (category === 'Favorites' && favorites.includes(tool.id))) &&
    [tool.name, tool.description, tool.group].join(' ').toLowerCase().includes(query));
  $('catalog-heading').textContent = category === 'All' ? 'All tools' : category;
  $('empty').hidden = matches.length > 0;
  $('empty').textContent = category === 'Favorites' && !query ? 'Star a tool to add it here.' : 'No tools match your search.';
  $('grid').replaceChildren(...matches.map(tool => {
    const saved = favorites.includes(tool.id);
    const card = element('article', '', 'card');
    const link = element('a', tool.name);
    link.href = '#tool/' + tool.id;
    const heading = element('h3');
    heading.append(link);
    const star = element('button', saved ? '★' : '☆');
    star.dataset.favorite = tool.id;
    star.setAttribute('aria-label', 'Favorite ' + tool.name);
    star.setAttribute('aria-pressed', saved);
    star.onclick = () => {
      favorites = saved ? favorites.filter(id => id !== tool.id) : [...favorites, tool.id];
      try { localStorage.setItem('toolspace-favorites', JSON.stringify(favorites)); } catch {}
      renderCatalog();
      (document.querySelector('[data-favorite="' + tool.id + '"]') || $('filters').lastElementChild)?.focus();
    };
    card.append(element('small',tool.group),heading,element('p',tool.description),star);
    return card;
  }));
}

function addField([name, title, type, preset]) {
  const label = element('label', title);
  const input = element(Array.isArray(type) ? 'select' : type === 'textarea' ? type : 'input');
  input.name = name;
  if (Array.isArray(type)) input.append(...type.map(value => new Option(value,value)));
  else if (type !== 'textarea') input.type = type;
  if (preset !== undefined) input.value = preset;
  label.append(input);
  form.append(label);
  return input;
}

function clearResult() {
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = undefined;
  $('download').removeAttribute('href');
  $('preview').removeAttribute('src');
  $('output').value = '';
  $('result').hidden = true;
}

function route() {
  const old = active;
  active = items.find(tool => location.hash === '#tool/' + tool.id);
  latestRun++;
  clearResult();
  $('status').textContent = active || !location.hash ? '' : 'Tool not found.';
  $('catalog').hidden = !!active;
  $('workspace').hidden = !active;
  document.title = active ? active.name + ' · Toolspace' : 'Toolspace — Browser tools';
  if (!active) {
    renderCatalog();
    if (old) document.querySelector('a[href="#tool/' + old.id + '"]')?.focus();
    return;
  }
  $('tool-title').textContent = active.name;
  $('tool-title').tabIndex = -1;
  $('tool-title').focus();
  $('tool-description').textContent = active.description;
  form.replaceChildren();
  if (active.files) {
    const input = addField(['files',active.files.multiple ? 'Files' : 'File','file']);
    input.accept = active.files.accept;
    input.multiple = active.files.multiple;
    input.required = true;
    const list = element('ol');
    list.hidden = true;
    input.onchange = () => {
      list.hidden = !input.files.length;
      list.replaceChildren(...Array.from(input.files, file => element('li',file.name)));
    };
    form.append(list);
  }
  active.fields.forEach(addField);
  form.append(element('button', 'Run tool'));
  form.lastElementChild.type = 'submit';
}

form.onsubmit = async event => {
  event.preventDefault();
  const tool = active;
  const revision = ++latestRun;
  const submit = form.querySelector('button[type="submit"]');
  const data = Object.fromEntries(new FormData(form));
  if (tool.files) data.files = Array.from(form.elements.files.files);
  clearResult();
  submit.disabled = true;
  $('status').textContent = 'Processing…';
  try {
    const value = await tool.run(data);
    if (revision !== latestRun) return;
    const isText = typeof value === 'string';
    const blob = isText ? new Blob([value],{type:'text/plain;charset=utf-8'}) : value.blob;
    resultUrl = URL.createObjectURL(blob);
    $('output').value = isText ? value : '';
    $('output').hidden = !isText;
    $('result').querySelector('label').hidden = !isText;
    $('copy').hidden = !isText;
    $('preview').hidden = !blob.type.startsWith('image/');
    if (!$('preview').hidden) $('preview').src = resultUrl;
    $('download').href = resultUrl;
    $('download').download = isText ? tool.id + '.' + (tool.extension || 'txt') : value.name;
    $('result').hidden = false;
    $('status').textContent = 'Output ready.';
  } catch (error) {
    if (revision === latestRun) $('status').textContent = error.message || 'The tool could not process this input.';
  } finally {
    submit.disabled = false;
  }
};

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('output').value);
    $('status').textContent = 'Copied.';
  } catch {
    $('output').select();
    $('status').textContent = 'Clipboard unavailable. Copy the selected text.';
  }
};
search.oninput = renderCatalog;
window.addEventListener('hashchange', route);
document.addEventListener('keydown', event => {
  if (event.key === '/' && !active && !event.target.matches('input,textarea,select,[contenteditable]')) {
    event.preventDefault();
    search.focus();
  }
});
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

