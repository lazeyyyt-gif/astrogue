const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');

app.setName('Astrogue Launcher');

const owner = 'lazeyyyt-gif';
const repository = 'astrogue';
const apiRoot = 'https://api.github.com/repos/' + owner + '/' + repository;
const rawRoot = 'https://raw.githubusercontent.com/' + owner + '/' + repository + '/main';
const dataRoot = app.getPath('userData');
const accountPath = path.join(dataRoot, 'accounts.json');

function readAccounts() {
  try {
    const data = JSON.parse(fs.readFileSync(accountPath, 'utf8'));
    return { users: Array.isArray(data.users) ? data.users : [], active: data.active || '' };
  } catch {
    return { users: [], active: '' };
  }
}

function writeAccounts(data) {
  fs.mkdirSync(dataRoot, { recursive: true });
  const temporary = accountPath + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2));
  fs.renameSync(temporary, accountPath);
}

function safeName(value) {
  return String(value || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
}

function safeTag(value) {
  const tag = String(value || '');
  if (!/^[a-zA-Z0-9._+-]{1,80}$/.test(tag) || tag === '.' || tag === '..' || tag.includes('..')) throw new Error('Invalid release tag.');
  return tag;
}

async function githubJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Astrogue-Launcher' } });
  if (!response.ok) throw new Error('GitHub returned ' + response.status + ' for ' + url);
  return response.json();
}

async function getReleases() {
  const releases = [];
  for (let page = 1; page <= 20; page += 1) {
    const batch = await githubJson(apiRoot + '/releases?per_page=100&page=' + page);
    if (!Array.isArray(batch) || batch.length === 0) break;
    releases.push(...batch.map(release => ({
      tag: release.tag_name,
      name: release.name || release.tag_name,
      date: release.published_at || release.created_at,
      notes: String(release.body || '').slice(0, 1200),
      prerelease: release.prerelease === true,
      assets: (release.assets || []).map(asset => ({
        name: asset.name,
        url: asset.browser_download_url,
        size: asset.size,
        digest: asset.digest || null
      }))
    })));
    if (batch.length < 100) break;
  }
  const knownTags = new Set(releases.map(release => release.tag));
  for (let page = 1; page <= 20; page += 1) {
    const tags = await githubJson(apiRoot + '/tags?per_page=100&page=' + page);
    if (!Array.isArray(tags) || tags.length === 0) break;
    for (const tag of tags) {
      if (!knownTags.has(tag.name)) releases.push({ tag: tag.name, name: tag.name, date: null, notes: 'Git tag source snapshot. Publish a Linux AppImage asset to make this version installable.', prerelease: false, assets: [] });
    }
    if (tags.length < 100) break;
  }
  return releases;
}

function accountDataPath(username, tag) {
  return path.join(dataRoot, 'profiles', username, 'versions', tag);
}

async function installRelease(tag) {
  tag = safeTag(tag);
  const releases = await getReleases();
  const release = releases.find(item => item.tag === tag);
  if (!release) throw new Error('Release not found.');
  const asset = release.assets.find(item => /\.appimage$/i.test(item.name));
  if (!asset || !asset.url.startsWith('https://github.com/')) throw new Error('This release has no downloadable Linux AppImage.');
  const directory = path.join(dataRoot, 'versions', tag);
  const destination = path.join(directory, 'Astrogue-' + tag + '.AppImage');
  await fsp.mkdir(directory, { recursive: true });
  const response = await fetch(asset.url, { headers: { 'User-Agent': 'Astrogue-Launcher' }, redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error('Release download failed: HTTP ' + response.status);
  const temporary = destination + '.download';
  const file = fs.createWriteStream(temporary, { mode: 0o755 });
  const hash = crypto.createHash('sha256');
  const transform = new (require('node:stream').Transform)({
    transform(chunk, encoding, callback) { hash.update(chunk); callback(null, chunk); }
  });
  await pipeline(response.body, transform, file);
  const digest = hash.digest('hex');
  if (asset.digest && asset.digest.startsWith('sha256:') && digest.toLowerCase() !== asset.digest.slice(7).toLowerCase()) {
    await fsp.rm(temporary, { force: true });
    throw new Error('Downloaded AppImage failed SHA-256 verification.');
  }
  await fsp.chmod(temporary, 0o755);
  await fsp.rename(temporary, destination);
  return { path: destination, digest };
}

async function installedVersions() {
  const directory = path.join(dataRoot, 'versions');
  try {
    const entries = await fsp.readdir(directory, { withFileTypes: true });
    const versions = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const tag = safeTag(entry.name);
      const file = path.join(directory, entry.name, 'Astrogue-' + tag + '.AppImage');
      try { await fsp.access(file, fs.constants.X_OK); versions.push(tag); } catch {}
    }
    return versions;
  } catch {
    return [];
  }
}

async function launchRelease(tag, username) {
  tag = safeTag(tag);
  username = safeName(username);
  if (!username) throw new Error('Choose a local username first.');
  const installed = path.join(dataRoot, 'versions', tag, 'Astrogue-' + tag + '.AppImage');
  await fsp.access(installed, fs.constants.X_OK);
  const profile = accountDataPath(username, tag);
  await fsp.mkdir(profile, { recursive: true });
  const child = spawn(installed, [], {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, ASTROGUE_DATA_ROOT: profile, ASTROGUE_PROFILE_ID: username + ':' + tag, ASTROGUE_LAUNCHER_USER: username, ASTROGUE_LAUNCHER_VERSION: tag }
  });
  child.unref();
  return { launched: true, profile };
}

async function getBlog() {
  try {
    const index = await (await fetch(rawRoot + '/blog/index.json', { headers: { 'User-Agent': 'Astrogue-Launcher' } })).json();
    const posts = [];
    for (const item of (Array.isArray(index.posts) ? index.posts : []).slice(0, 30)) {
      if (!item || typeof item.path !== 'string' || !/^blog\/posts\/[a-z0-9-]+\.md$/.test(item.path)) continue;
      const response = await fetch(rawRoot + '/' + item.path, { headers: { 'User-Agent': 'Astrogue-Launcher' } });
      if (!response.ok) continue;
      posts.push({ ...item, markdown: (await response.text()).slice(0, 30000) });
    }
    return posts;
  } catch {
    return [];
  }
}

ipcMain.handle('accounts:get', () => readAccounts());
ipcMain.handle('accounts:select', (_, value) => {
  const username = safeName(value);
  if (username.length < 3) throw new Error('Usernames need at least three letters or numbers.');
  const data = readAccounts();
  if (!data.users.includes(username)) data.users.push(username);
  data.active = username;
  writeAccounts(data);
  return data;
});
ipcMain.handle('releases:get', () => getReleases());
ipcMain.handle('versions:get', () => installedVersions());
ipcMain.handle('release:install', (_, tag) => installRelease(tag));
ipcMain.handle('release:launch', (_, tag, username) => launchRelease(tag, username));
ipcMain.handle('blog:get', () => getBlog());
ipcMain.handle('external:open', (_, url) => {
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) throw new Error('Only HTTPS links are allowed.');
  return shell.openExternal(url);
});

app.whenReady().then(() => {
  const window = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 850,
    minHeight: 650,
    backgroundColor: '#080a0f',
    title: 'Astrogue Launcher',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  window.loadFile(path.join(__dirname, 'index.html'));
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
