// ==========================================
// إعدادات ثابتة
// ==========================================
const STORAGE_KEY = 'tafreda-goods-v1';

// أسماء السلع الأساسية (موجودة في الـ HTML مسبقًا، هنا فقط للمرجعية)
const DEFAULT_PRODUCT_NAMES = ['سكر معبأ', 'زيت خليط'];

// قائمة السلع الإضافية المقترحة في القائمة المنبثقة (بدون السلع الأساسية)
const SUGGESTED_EXTRA_PRODUCTS = ['مكرونه', 'جبنه', 'صابون تواليت', 'شاي', 'حلاوة'];

// ==========================================
// عناصر DOM
// ==========================================
const goodsContainer = document.getElementById('goods-container');
const emptyState = document.getElementById('empty-state');
const itemsCountEl = document.getElementById('items-count');
const btnAddProduct = document.getElementById('btn-add-product');

const deleteModal = document.getElementById('delete-modal');
const modalItemName = document.getElementById('modal-item-name');
const modalCancel = document.getElementById('modal-cancel');
const modalConfirm = document.getElementById('modal-confirm');

let itemPendingDelete = null; // العنصر المطلوب حذفه حاليًا (لحد ما يتأكد المستخدم)

// ==========================================
// تحميل/حفظ البيانات
// ==========================================
function loadGoods() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch (e) {
        return [];
    }
}

function saveGoods() {
    const items = [];

    goodsContainer.querySelectorAll('.product-item').forEach(row => {
        const isDefault = row.dataset.default === 'true';
        const name = isDefault
            ? row.querySelector('.name-text').textContent.trim()
            : row.querySelector('.name-input').value.trim();
        const price = row.querySelector('.price-input').value;

        if (name && price) {
            items.push({ name, price: parseFloat(price).toFixed(2), isDefault });
        }
    });

    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    updateItemsCount();
}

// ==========================================
// القائمة المنسدلة لاسم السلعة (للسلع الإضافية فقط)
// ==========================================
function getAlreadyUsedExtraNames() {
    const used = new Set();
    goodsContainer.querySelectorAll('.product-item[data-default="false"] .name-input').forEach(input => {
        if (input.value.trim()) used.add(input.value.trim());
    });
    return used;
}

function attachNameDropdown(row) {
    const nameInput = row.querySelector('.name-input');
    const dropdown = row.querySelector('.name-dropdown');

    function renderDropdown() {
        const usedNames = getAlreadyUsedExtraNames();
        const currentValue = nameInput.value.trim();

        const options = SUGGESTED_EXTRA_PRODUCTS.filter(name => {
            const isUsedElsewhere = usedNames.has(name) && name !== currentValue;
            const matchesFilter = name.includes(currentValue);
            return !isUsedElsewhere && matchesFilter;
        });

        if (options.length === 0) {
            dropdown.innerHTML = `<div style="padding:10px; color:var(--text-muted); font-size:14px;">لا توجد اقتراحات، اكتب اسمًا جديدًا</div>`;
        } else {
            dropdown.innerHTML = options.map(name => `
                <div class="dropdown-option" data-name="${name}" style="padding:10px; cursor:pointer; font-size:14px; color:var(--text-main); transition: background 0.15s ease;">
                    ${name}
                </div>
            `).join('');
        }

        dropdown.style.display = 'block';

        // تعيين تأثير التحويم (hover) يدويًا لأن inline لا يدعم pseudo-classes
        dropdown.querySelectorAll('.dropdown-option').forEach(opt => {
            opt.addEventListener('mouseenter', () => {
                opt.style.background = 'var(--accent-soft)';
            });
            opt.addEventListener('mouseleave', () => {
                opt.style.background = 'transparent';
            });
            opt.addEventListener('click', () => {
                nameInput.value = opt.dataset.name;
                dropdown.style.display = 'none';
                saveGoods();
                nameInput.focus();
            });
        });
    }

    nameInput.addEventListener('click', renderDropdown);
    nameInput.addEventListener('input', renderDropdown);
    nameInput.addEventListener('blur', () => {
        // تأخير بسيط عشان يدي فرصة لحدث الـ click على عنصر القائمة يتنفذ الأول
        setTimeout(() => {
            dropdown.style.display = 'none';
            saveGoods();
        }, 150);
    });
}

// إخفاء أي قائمة منبثقة مفتوحة لو ضغطنا في مكان تاني بره الصف بتاعها
document.addEventListener('click', (e) => {
    document.querySelectorAll('.product-item[data-default="false"]').forEach(row => {
        const nameInput = row.querySelector('.name-input');
        const dropdown = row.querySelector('.name-dropdown');
        if (dropdown && !row.contains(e.target)) {
            dropdown.style.display = 'none';
        }
    });
});

// ==========================================
// بناء صف سلعة جديدة (غير أساسية)
// ==========================================
function createProductRow(name = '', price = '') {
    const row = document.createElement('div');
    row.className = 'product-item';
    row.dataset.default = 'false';

    row.innerHTML = `
        <div class="product-name">
            <div style="position:relative;">
                <input type="text" class="form-control name-input" placeholder="اسم السلعة" value="${name}" autocomplete="off">
                <div class="name-dropdown" style="
                    display:none;
                    position:absolute;
                    top:100%;
                    right:0;
                    left:0;
                    background:var(--bg-elevated);
                    border:1px solid var(--border);
                    border-radius:6px;
                    margin-top:4px;
                    max-height:200px;
                    overflow-y:auto;
                    z-index:20;
                    box-shadow:0 4px 10px rgba(0,0,0,0.4);
                    color:var(--text-main);
                "></div>
            </div>
        </div>
        <div class="price-field">
            <input type="number" class="form-control price-input" placeholder="0.00" min="0" step="0.25" value="${price}">
            <span class="unit">ج.م</span>
        </div>
        <div class="item-actions">
            <button type="button" class="delete-icon-btn" aria-label="حذف السلعة">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6h16Z"
                        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
            </button>
        </div>
    `;

    goodsContainer.appendChild(row);

    attachNameDropdown(row);

    row.querySelector('.price-input').addEventListener('input', saveGoods);
    row.querySelector('.name-input').addEventListener('change', saveGoods);

    row.querySelector('.delete-icon-btn').addEventListener('click', () => {
        openDeleteModal(row);
    });

    updateItemsCount();
    updateEmptyState();

    return row;
}

// ==========================================
// نافذة تأكيد الحذف
// ==========================================
function openDeleteModal(row) {
    itemPendingDelete = row;
    const nameInput = row.querySelector('.name-input');
    modalItemName.textContent = nameInput ? (nameInput.value.trim() || 'السلعة') : 'السلعة';
    deleteModal.hidden = false;
}

function closeDeleteModal() {
    itemPendingDelete = null;
    deleteModal.hidden = true;
}

modalCancel.addEventListener('click', closeDeleteModal);

modalConfirm.addEventListener('click', () => {
    if (itemPendingDelete) {
        itemPendingDelete.remove();
        saveGoods();
        updateEmptyState();
    }
    closeDeleteModal();
});

deleteModal.addEventListener('click', (e) => {
    if (e.target === deleteModal) closeDeleteModal();
});

// ==========================================
// عداد السلع وحالة القائمة الفارغة
// ==========================================
function updateItemsCount() {
    const count = goodsContainer.querySelectorAll('.product-item').length;
    itemsCountEl.textContent = `${count} سلعة`;
}

function updateEmptyState() {
    const count = goodsContainer.querySelectorAll('.product-item').length;
    emptyState.hidden = count > 0;
}

// ==========================================
// تحميل البيانات المحفوظة عند فتح الصفحة
// ==========================================
function initFromStorage() {
    const savedGoods = loadGoods();

    // تعبئة أسعار السلع الأساسية (موجودة في الـ HTML مسبقًا)
    goodsContainer.querySelectorAll('.product-item[data-default="true"]').forEach(row => {
        const name = row.querySelector('.name-text').textContent.trim();
        const saved = savedGoods.find(g => g.isDefault && g.name === name);
        const priceInput = row.querySelector('.price-input');

        if (saved) priceInput.value = saved.price;

        priceInput.addEventListener('input', saveGoods);
    });

    // إعادة بناء صفوف السلع الإضافية المحفوظة
    savedGoods
        .filter(g => !g.isDefault)
        .forEach(g => createProductRow(g.name, g.price));

    updateItemsCount();
    updateEmptyState();
}

// ==========================================
// زرار إضافة سلعة جديدة
// ==========================================
btnAddProduct.addEventListener('click', () => {
    const row = createProductRow('', '');
    row.querySelector('.name-input').focus();
});

// ==========================================
// بدء التشغيل
// ==========================================
initFromStorage();