const $ = selector => document.querySelector(selector);
let activeAccount = '';
let installedVersions = [];
let releases = [];

function safeInline(parent, source) {
  const pattern = /(\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|!\[([^\]]*)\]\((https:\/\/[^\s)]+)\))/g;
  let position = 0;
  for (const match of source.matchAll(pattern)) {
    parent.append(document.createTextNode(source.slice(position, match.index)));
    if (match[6] !== undefined) {
      const image = document.createElement('img');
      image.alt = match[6];
      image.src = match[7];
      image.loading = 'lazy';
      parent.append(image);
    } else if (match[4] !== undefined) {
      const link = document.createElement('a');
      link.href = match[5];
      link.textContent = match[4];
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      parent.append(link);
    } else {
      const element = document.createElement(match[2] !== undefined ? 'strong' : 'em');
      element.textContent = match[2] || match[3];
      parent.append(element);
    }
    position = match.index + match[0].length;
  }
  parent.append(document.createTextNode(source.slice(position)));
}

function renderMarkdown(target, markdown) {
  target.replaceChildren();
  let list = null;
  let code = null;
  let ordered = false;
  for (const line of String(markdown || '').split(/\r?\n/)) {
    if (line.trim().startsWith('```')) {
      if (code) {
        target.append(code);
        code = null;
      } else {
        code = document.createElement('pre');
        code.append(document.createElement('code'));
      }
      list = null;
      continue;
    }
    if (code) {
      code.firstChild.textContent += (code.firstChild.textContent ? '\n' : '') + line;
      continue;
    }
    if (!line.trim()) { list = null; continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
      target.append(document.createElement('hr'));
      list = null;
      continue;
    }
    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    const number = /^\d+[.)]\s+(.+)$/.exec(line);
    const quote = /^>\s?(.+)$/.exec(line);
    const isList = !!(bullet || number);
    const nextOrdered = !!number;
    if (isList && (!list || ordered !== nextOrdered)) {
      list = document.createElement(nextOrdered ? 'ol' : 'ul');
      target.append(list);
    }
    if (!isList) list = null;
    ordered = nextOrdered;
    const element = document.createElement(heading ? 'h' + heading[1].length : quote ? 'blockquote' : isList ? 'li' : 'p');
    safeInline(element, heading ? heading[2] : bullet ? bullet[1] : number ? number[1] : quote ? quote[1] : line);
    (isList ? list : target).append(element);
  }
  if (code) target.append(code);
}

async function loadBlog() {
  const posts = await window.launcher.blog();
  const row = $('#blog');
  row.replaceChildren();
  if (!posts.length) { row.textContent = 'No published transmissions yet.'; return; }
  posts.forEach(post => {
    const button = document.createElement('button');
    button.className = 'blog-card';
    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.textContent = post.icon || '✦';
    const title = document.createElement('strong');
    title.textContent = post.title || 'Untitled dispatch';
    const date = document.createElement('small');
    date.textContent = post.date || '';
    button.append(icon, title, date);
    button.addEventListener('click', () => {
      $('#postView').classList.remove('hidden');
      $('#blog').classList.add('hidden');
      renderMarkdown($('#postBody'), post.markdown);
      $('#postView').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    row.append(button);
  });
}

function renderReleases() {
  const container = $('#releases');
  container.replaceChildren();
  releases.forEach(release => {
    const row = document.createElement('article');
    row.className = 'release';
    const details = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = release.name;
    const date = document.createElement('small');
    date.textContent = release.tag + ' · ' + (release.date ? new Date(release.date).toLocaleDateString() : 'Undated') + (release.prerelease ? ' · PRE-RELEASE' : '');
    const notes = document.createElement('div');
    notes.className = 'notes';
    notes.textContent = release.notes || 'No release notes.';
    details.append(title, date, notes);
    const installed = installedVersions.includes(release.tag);
    const install = document.createElement('button');
    install.className = 'ghost';
    install.textContent = installed ? 'INSTALLED' : 'INSTALL';
    install.disabled = installed || !release.assets.some(asset => /\.appimage$/i.test(asset.name));
    install.addEventListener('click', async () => {
      install.disabled = true;
      install.textContent = 'DOWNLOADING…';
      try {
        await window.launcher.install(release.tag);
        installedVersions = await window.launcher.installed();
        renderReleases();
      } catch (error) {
        install.disabled = false;
        install.textContent = 'RETRY';
        alert(error.message);
      }
    });
    const launch = document.createElement('button');
    launch.textContent = 'LAUNCH';
    launch.disabled = !installed;
    launch.addEventListener('click', async () => {
      if (!activeAccount) return alert('Create or select a local pilot first.');
      try { await window.launcher.launch(release.tag, activeAccount); }
      catch (error) { alert(error.message); }
    });
    row.append(details, install, launch);
    container.append(row);
  });
  if (!releases.length) container.textContent = 'No GitHub releases were found.';
}

function renderAccounts(users, active) {
  const select = $('#accountsList');
  select.replaceChildren(new Option('SELECT PILOT', ''));
  (users || []).forEach(username => select.add(new Option(username, username)));
  select.value = active || '';
}

async function refreshReleases() {
  $('#releases').textContent = 'Fetching release history…';
  try {
    releases = await window.launcher.releases();
    installedVersions = await window.launcher.installed();
    renderReleases();
  } catch (error) {
    $('#releases').textContent = error.message;
  }
}

$('#saveAccount').addEventListener('click', async () => {
  try {
    const data = await window.launcher.selectAccount($('#username').value);
    activeAccount = data.active;
    $('#username').value = activeAccount;
    renderAccounts(data.users, activeAccount);
    $('#activeProfile').textContent = 'ACTIVE LOCAL PILOT // ' + activeAccount.toUpperCase();
  } catch (error) { alert(error.message); }
});
$('#accountsList').addEventListener('change', () => { $('#username').value = $('#accountsList').value; });
$('#refresh').addEventListener('click', refreshReleases);
$('#closePost').addEventListener('click', () => { $('#postView').classList.add('hidden'); $('#blog').classList.remove('hidden'); });
$('#postBody').addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link) { event.preventDefault(); window.launcher.openExternal(link.href); }
});
(async function initialize() {
  const accounts = await window.launcher.accounts();
  activeAccount = accounts.active || '';
  $('#username').value = activeAccount;
  renderAccounts(accounts.users, activeAccount);
  $('#activeProfile').textContent = activeAccount ? 'ACTIVE LOCAL PILOT // ' + activeAccount.toUpperCase() : 'NO LOCAL PILOT SELECTED';
  await Promise.all([loadBlog(), refreshReleases()]);
})();
