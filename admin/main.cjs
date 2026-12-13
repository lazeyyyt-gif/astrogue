const { app, BrowserWindow, ipcMain, safeStorage } = require('electron');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

app.setName('Astrogue Admin');
const owner = 'lazeyyyt-gif';
const repository = 'astrogue';
const branch = 'main';
const apiRoot = 'https://api.github.com/repos/' + owner + '/' + repository;
const tokenPath = path.join(app.getPath('userData'), 'github-token.bin');
const keyringAttributes = ['service', 'astrogue-admin', 'account', 'github-token'];

function hasElectronEncryption() {
  return safeStorage.isEncryptionAvailable();
}

function readKeyringToken() {
  try {
    return execFileSync('secret-tool', ['lookup', ...keyringAttributes], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
  } catch (error) {
    if (error.status === 1 && !error.stderr?.length) return '';
    throw new Error('Could not access the Linux keyring. Make sure your Secret Service keyring is unlocked.');
  }
}

function saveKeyringToken(token) {
  try {
    execFileSync('secret-tool', [
      'store',
      '--label=Astrogue Admin GitHub token',
      ...keyringAttributes
    ], {
      input: token,
      encoding: 'utf8',
      stdio: ['pipe', 'ignore', 'pipe']
    });
  } catch {
    throw new Error('Could not save the token to the Linux keyring. Make sure your Secret Service keyring is unlocked.');
  }
}

function readToken() {
  if (process.platform === 'linux' && !hasElectronEncryption()) {
    return readKeyringToken();
  }
  if (!fs.existsSync(tokenPath)) return '';
  if (!hasElectronEncryption()) {
    throw new Error('Secure token storage is unavailable on this system.');
  }
  return safeStorage.decryptString(fs.readFileSync(tokenPath));
}

function saveToken(token) {
  const value = String(token || '').trim();
  if (!value) throw new Error('Enter a GitHub token first.');

  if (process.platform === 'linux' && !hasElectronEncryption()) {
    saveKeyringToken(value);
    return;
  }
  if (!hasElectronEncryption()) {
    throw new Error('Secure token storage is unavailable on this system.');
  }
  fs.mkdirSync(path.dirname(tokenPath), { recursive: true });
  fs.writeFileSync(tokenPath, safeStorage.encryptString(value));
}

async function githubRequest(url, method = 'GET', body) {
  const token = readToken();
  if (!token) throw new Error('Save a GitHub token with repository Contents read/write permission first.');
  const response = await fetch(url, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Astrogue-Admin',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || 'GitHub API error ' + response.status);
  return result;
}

async function readFile(filePath) {
  try {
    const file = await githubRequest(apiRoot + '/contents/' + filePath + '?ref=' + branch);
    return { sha: file.sha, content: Buffer.from(file.content, 'base64').toString('utf8') };
  } catch (error) {
    if (String(error.message).includes('Not Found')) return { sha: null, content: '' };
    throw error;
  }
}

async function writeFile(filePath, content, message, sha) {
  const body = { message, content: Buffer.from(content, 'utf8').toString('base64'), branch };
  if (sha) body.sha = sha;
  return githubRequest(apiRoot + '/contents/' + filePath, 'PUT', body);
}

async function getPosts() {
  const indexFile = await readFile('blog/index.json');
  if (!indexFile.content) return [];
  const index = JSON.parse(indexFile.content);
  const posts = [];
  for (const post of (Array.isArray(index.posts) ? index.posts : [])) {
    if (!post || !/^blog\/posts\/[a-z0-9-]+\.md$/.test(post.path || '')) continue;
    const file = await readFile(post.path);
    posts.push({ ...post, markdown: file.content });
  }
  return posts;
}

function slugify(value) {
  const slug = String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  if (!slug) throw new Error('Post title must contain letters or numbers.');
  return slug;
}

async function publishPost(post) {
  const title = String(post.title || '').trim().slice(0, 120);
  const markdown = String(post.markdown || '').trim().slice(0, 30000);
  const icon = String(post.icon || '✦').slice(0, 8);
  if (!title || !markdown) throw new Error('A title and Markdown body are required.');
  const requestedPath = String(post.path || '');
  const filePath = requestedPath && /^blog\/posts\/[a-z0-9-]+\.md$/.test(requestedPath) ? requestedPath : 'blog/posts/' + slugify(title) + '.md';
  const indexFile = await readFile('blog/index.json');
  const index = indexFile.content ? JSON.parse(indexFile.content) : { posts: [] };
  const oldPost = await readFile(filePath);
  await writeFile(filePath, markdown + '\n', 'Publish blog post: ' + title, oldPost.sha);
  const metadata = { title, icon, date: new Date().toISOString().slice(0, 10), path: filePath };
  const posts = (index.posts || []).filter(item => item.path !== filePath);
  posts.unshift(metadata);
  await writeFile('blog/index.json', JSON.stringify({ posts: posts.slice(0, 50) }, null, 2) + '\n', 'Update Astrogue launcher blog', indexFile.sha);
  return metadata;
}

ipcMain.handle('admin:token-save', (_, token) => {
  saveToken(token);
  return { saved: true };
});
ipcMain.handle('admin:posts', () => getPosts());
ipcMain.handle('admin:publish', (_, post) => publishPost(post));

app.whenReady().then(() => {
  const window = new BrowserWindow({
    width: 1180,
    height: 900,
    minWidth: 850,
    minHeight: 650,
    backgroundColor: '#080a0f',
    title: 'Astrogue Admin',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  window.loadFile(path.join(__dirname, 'index.html'));
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
