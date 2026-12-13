const $ = selector => document.querySelector(selector);
let loadedPosts = [];
let editingPath = null;

function inlineMarkdown(parent, source) {
  const pattern = /(\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|!\[([^\]]*)\]\((https:\/\/[^\s)]+)\))/g;
  let position = 0;
  for (const match of source.matchAll(pattern)) {
    parent.append(document.createTextNode(source.slice(position, match.index)));
    if (match[6] !== undefined) {
      const image = document.createElement('img');
      image.src = match[7];
      image.alt = match[6];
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
    inlineMarkdown(element, heading ? heading[2] : bullet ? bullet[1] : number ? number[1] : quote ? quote[1] : line);
    (isList ? list : target).append(element);
  }
  if (code) target.append(code);
}

function updatePreview() {
  renderMarkdown($('#previewBody'), $('#markdown').value);
}

function clearEditor() {
  $('#title').value = '';
  $('#markdown').value = '';
  $('#icon').selectedIndex = 0;
  $('#postState').textContent = 'NEW DISPATCH';
  editingPath = null;
  updatePreview();
}

async function loadPosts() {
  $('#status').textContent = 'LOADING…';
  try {
    loadedPosts = await window.astrogueAdmin.posts();
    $('#posts').replaceChildren();
    loadedPosts.forEach(post => {
      const row = document.createElement('div');
      row.className = 'post-entry';
      const title = document.createElement('strong');
      title.textContent = (post.icon || '✦') + ' ' + post.title;
      const edit = document.createElement('button');
      edit.className = 'secondary';
      edit.textContent = 'EDIT';
      edit.addEventListener('click', () => {
        $('#title').value = post.title;
        $('#markdown').value = post.markdown;
        $('#icon').value = post.icon || '✦';
        editingPath = post.path;
        $('#postState').textContent = 'EDITING EXISTING POST';
        updatePreview();
      });
      row.append(title, edit);
      $('#posts').append(row);
    });
    if (!loadedPosts.length) $('#posts').textContent = 'No published posts yet.';
    $('#status').textContent = 'CONNECTED · ' + loadedPosts.length + ' POSTS';
  } catch (error) {
    $('#status').textContent = 'PUBLISHING UNAVAILABLE';
    alert(error.message);
  }
}

$('#saveToken').addEventListener('click', async () => {
  try {
    await window.astrogueAdmin.saveToken($('#token').value);
    $('#token').value = '';
    $('#status').textContent = 'TOKEN ENCRYPTED LOCALLY';
    await loadPosts();
  } catch (error) { alert(error.message); }
});
$('#loadPosts').addEventListener('click', loadPosts);
$('#newPost').addEventListener('click', clearEditor);
$('#preview').addEventListener('click', updatePreview);
$('#markdown').addEventListener('input', updatePreview);
$('#publish').addEventListener('click', async () => {
  const button = $('#publish');
  button.disabled = true;
  button.textContent = 'PUBLISHING…';
  try {
    const post = await window.astrogueAdmin.publish({ title: $('#title').value, icon: $('#icon').value, markdown: $('#markdown').value, path: editingPath });
    $('#status').textContent = 'PUBLISHED · ' + post.path;
    await loadPosts();
  } catch (error) { alert(error.message); }
  finally { button.disabled = false; button.textContent = 'PUBLISH TO LAUNCHER'; }
});
