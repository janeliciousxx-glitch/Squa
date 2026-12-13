const DB_NAME = 'janelPortfolioDB';
const STORE_NAME = 'outputs';
let db;
let selectedFile = null;
let currentFilter = 'All';

const $ = (id) => document.getElementById(id);

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function storeRequest(mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const store = tx.objectStore(STORE_NAME);
    const request = action(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
const getAllOutputs = () => storeRequest('readonly', store => store.getAll());
const saveOutput = output => storeRequest('readwrite', store => store.add(output));
const updateOutput = output => storeRequest('readwrite', store => store.put(output));
const deleteOutput = id => storeRequest('readwrite', store => store.delete(id));

function categoryGroup(category) {
  if (category === 'Infographics') return 'Infographics';
  if (category === 'Projects') return 'Projects';
  return 'Activities';
}
function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function imageURL(blob) { return URL.createObjectURL(blob); }

async function renderOutputs() {
  const outputs = await getAllOutputs();
  const grid = $('outputGrid');
  const filtered = outputs.filter(item => currentFilter === 'All' || categoryGroup(item.category) === currentFilter);
  $('allCount').textContent = outputs.length;
  $('workCount').textContent = `${filtered.length} ${filtered.length === 1 ? 'OUTPUT' : 'OUTPUTS'}`;
  grid.innerHTML = '';
  if (!filtered.length) {
    const message = currentFilter === 'All' ? 'Your gallery starts here.' : `No ${currentFilter.toLowerCase()} yet.`;
    const detail = currentFilter === 'All' ? 'Your infographic designs and class outputs will appear here. Open Manage outputs to add your first work.' : 'Try another category or add a new output to this collection.';
    grid.innerHTML = `<div class="empty-state"><div class="empty-illustration"><span>✿</span><i>✧</i></div><h3>${message}</h3><p>${detail}</p><button class="text-link" id="emptyManage">Add your first output <span>→</span></button></div>`;
    $('emptyManage').addEventListener('click', openManagePanel);
    return;
  }
  filtered.sort((a,b) => b.createdAt - a.createdAt).forEach(item => {
    const url = imageURL(item.image);
    const card = document.createElement('article');
    card.className = 'output-card';
    card.innerHTML = `<img class="output-thumb" src="${url}" alt="${escapeHTML(item.title)}" loading="lazy"><div class="output-meta"><span class="output-category">${escapeHTML(item.category)}</span><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.description || 'A learning output from my digital portfolio.')}</p><div class="card-actions"><button class="small-action view-action" type="button">View</button><button class="small-action edit-action" type="button">Edit</button><button class="small-action delete-action" type="button">Delete</button></div></div>`;
    card.querySelector('.output-thumb').addEventListener('click', () => showPreview(item, url));
    card.querySelector('.view-action').addEventListener('click', () => showPreview(item, url));
    card.querySelector('.edit-action').addEventListener('click', () => editOutput(item));
    card.querySelector('.delete-action').addEventListener('click', () => removeOutput(item.id));
    grid.appendChild(card);
  });
}
function showPreview(item, url) {
  $('previewImage').src = url;
  $('previewImage').alt = item.title;
  $('previewCategory').textContent = item.category;
  $('previewTitle').textContent = item.title;
  $('previewDescription').textContent = item.description || '';
  $('previewDialog').showModal();
}
function openManagePanel() {
  $('managePanel').hidden = false;
  $('managePanel').scrollIntoView({behavior:'smooth', block:'start'});
  $('manageToggle').textContent = '− Close manager';
}
async function editOutput(item) {
  openManagePanel();
  $('outputTitle').value = item.title;
  $('outputCategory').value = item.category;
  $('outputDescription').value = item.description || '';
  $('fileName').textContent = 'Keep the existing image, or choose a replacement.';
  $('imageInput').required = false;
  $('outputForm').dataset.editId = item.id;
  $('formStatus').textContent = 'Editing an existing output. Save changes when ready.';
  $('outputTitle').focus();
}
async function removeOutput(id) {
  if (!confirm('Delete this output from this browser? This cannot be undone.')) return;
  await deleteOutput(id);
  await renderOutputs();
}

$('menuToggle').addEventListener('click', () => {
  const nav = $('mainNav');
  const isOpen = nav.classList.toggle('open');
  $('menuToggle').setAttribute('aria-expanded', String(isOpen));
  $('menuToggle').textContent = isOpen ? '×' : '☰';
});
document.querySelectorAll('.nav-link').forEach(link => link.addEventListener('click', () => {
  $('mainNav').classList.remove('open');
  $('menuToggle').setAttribute('aria-expanded', 'false');
  $('menuToggle').textContent = '☰';
}));
$('manageToggle').addEventListener('click', () => {
  const panel = $('managePanel');
  panel.hidden = !panel.hidden;
  $('manageToggle').textContent = panel.hidden ? '＋ Manage outputs' : '− Close manager';
  if (!panel.hidden) panel.scrollIntoView({behavior:'smooth', block:'start'});
});
$('emptyManage').addEventListener('click', openManagePanel);
$('imageInput').addEventListener('change', event => {
  selectedFile = event.target.files[0] || null;
  $('fileName').textContent = selectedFile ? selectedFile.name : 'No file selected';
});
$('outputForm').addEventListener('submit', async event => {
  event.preventDefault();
  const status = $('formStatus');
  const title = $('outputTitle').value.trim();
  if (!title) { status.textContent = 'Please enter a title.'; return; }
  if (!selectedFile && !$('outputForm').dataset.editId) { status.textContent = 'Please choose an image first.'; return; }
  if (selectedFile && !['image/png','image/jpeg','image/webp'].includes(selectedFile.type)) { status.textContent = 'Please use a PNG, JPG, or WEBP image.'; return; }
  if (selectedFile && selectedFile.size > 5 * 1024 * 1024) { status.textContent = 'The image is too large. Maximum size is 5 MB.'; return; }
  try {
    const editId = $('outputForm').dataset.editId;
    if (editId) {
      const all = await getAllOutputs();
      const existing = all.find(item => item.id === Number(editId));
      if (!existing) throw new Error('This output could not be found.');
      existing.title = title;
      existing.category = $('outputCategory').value;
      existing.description = $('outputDescription').value.trim();
      if (selectedFile) existing.image = selectedFile;
      await updateOutput(existing);
      status.textContent = 'Your changes have been saved!';
    } else {
      await saveOutput({title, category:$('outputCategory').value, description:$('outputDescription').value.trim(), image:selectedFile, createdAt:Date.now()});
      status.textContent = 'Your output has been added!';
    }
    $('outputForm').reset();
    delete $('outputForm').dataset.editId;
    $('imageInput').required = true;
    selectedFile = null;
    $('fileName').textContent = 'No file selected';
    await renderOutputs();
  } catch (error) {
    status.textContent = error.name === 'QuotaExceededError' ? 'Browser storage is full. Remove some large images and try again.' : `Could not save: ${error.message}`;
  }
});
$('filters').addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  currentFilter = button.dataset.filter;
  document.querySelectorAll('.filter').forEach(filter => filter.classList.toggle('active', filter === button));
  renderOutputs();
});
$('closePreview').addEventListener('click', () => $('previewDialog').close());
$('previewDialog').addEventListener('click', event => { if (event.target === $('previewDialog')) $('previewDialog').close(); });
$('year').textContent = new Date().getFullYear();

(async function init() {
  try {
    db = await openDatabase();
    await renderOutputs();
  } catch (error) {
    $('workCount').textContent = 'STORAGE UNAVAILABLE';
    $('emptyState').innerHTML = '<h3>Gallery storage is unavailable.</h3><p>Please open this site in a modern browser with local storage enabled.</p>';
  }
})();
