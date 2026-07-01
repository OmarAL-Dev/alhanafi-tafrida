const btnCreate = document.getElementById('btn-create-tafreda');

const Prices = [48.5, 98.5, 148.5, 198.5, 223.5, 248.5, 273.5];

// تطبيع النص العربي: بيوحّد الحروف المتشابهة اللي بتتكتب غلط بسهولة (ة/ه، أ/إ/آ/ا، ى/ي)
// وبيشيل التشكيل والمسافات الزيادة، عشان اسم السلعة يفضل يتعرف عليه حتى لو اتكتب بشكل مختلف شوية
function normalizeArabic(str) {
    return (str || '')
        .trim()
        .replace(/[\u064B-\u065F\u0670]/g, '') // إزالة التشكيل
        .replace(/[إأآا]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/[ؤئ]/g, 'ء')
        .replace(/\s+/g, ' ');
}

function buildNormalizedMap(rawMap) {
    const result = {};
    Object.entries(rawMap).forEach(([key, value]) => {
        result[normalizeArabic(key)] = value;
    });
    return result;
}

// لو الـ data الأصلية مفيهاش حقل max، حط القيم هنا كـ fallback
const MAX_OVERRIDES = {
    'سكر معبأ': 6,
    'زيت خليط': 4
};

// أولوية السلع الإضافية (غير الأساسية): رقم أصغر = أولوية أعلى في الاستخدام
// أي سلعة مش موجودة هنا هتاخد أولوية افتراضية منخفضة (99)
const PRIORITY_OVERRIDES = {
    'مكرونه': 1
};

const MAX_OVERRIDES_NORMALIZED = buildNormalizedMap(MAX_OVERRIDES);
const PRIORITY_OVERRIDES_NORMALIZED = buildNormalizedMap(PRIORITY_OVERRIDES);

function getMaxQty(item) {
    return item.max ?? MAX_OVERRIDES_NORMALIZED[normalizeArabic(item.name)] ?? Infinity;
}

function getPriority(item) {
    return item.priority ?? PRIORITY_OVERRIDES_NORMALIZED[normalizeArabic(item.name)] ?? 99;
}

function toCents(price) {
    const num = parseFloat(price);
    if (isNaN(num)) {
        throw new Error(`سعر غير صالح: "${price}"`);
    }
    return Math.round(num * 100);
}

function findClosestCombo(remainingCents, extraItems) {
    if (extraItems.length === 0 || remainingCents <= 0) {
        return { sum: 0, counts: {} };
    }

    const prices = extraItems.map(it => toCents(it.price));
    const minPrice = Math.min(...prices);

    // buffer نسبي: أكبر قيمة بين 15 جنيه أو 30% من المتبقي، عشان يفضل كافي مهما كبر السعر المستهدف
    const buffer = Math.max(1500, Math.round(remainingCents * 0.3));
    const maxSum = remainingCents + buffer;

    const dp = new Array(maxSum + 1).fill(-1);
    dp[0] = -2;

    for (let s = minPrice; s <= maxSum; s++) {
        for (let i = 0; i < prices.length; i++) {
            const p = prices[i];
            if (p <= s && dp[s - p] !== -1) {
                dp[s] = i;
                break;
            }
        }
    }

    let bestSum = 0;
    let bestDiff = Infinity;
    for (let s = 0; s <= maxSum; s++) {
        if (dp[s] !== -1) {
            const diff = Math.abs(remainingCents - s);
            // عند تساوي الفرق، فضّل التوليفة الأكبر (الأقرب من فوق) بدل الأصغر
            if (diff < bestDiff || (diff === bestDiff && s > bestSum)) {
                bestDiff = diff;
                bestSum = s;
            }
        }
    }

    const counts = {};
    let s = bestSum;
    while (s > 0) {
        const i = dp[s];
        const name = extraItems[i].name;
        counts[name] = (counts[name] || 0) + 1;
        s -= prices[i];
    }

    return { sum: bestSum, counts };
}

function buildRow(numPeople, targetPrice, goods) {
    const defaultItems = goods.filter(g => g.isDefault);
    const extraItems = goods
        .filter(g => !g.isDefault)
        .slice()
        .sort((a, b) => getPriority(a) - getPriority(b));

    let baseCents = 0;
    const itemCounts = {};

    defaultItems.forEach(item => {
        // ياخد الـ max من الـ item نفسه لو موجود، وإلا من MAX_OVERRIDES (بعد التطبيع)، وإلا مفيش سقف
        const maxQty = getMaxQty(item);
        const qty = Math.min(numPeople, maxQty);

        itemCounts[item.name] = qty;
        baseCents += toCents(item.price) * qty;
    });

    const targetCents = Math.round(targetPrice * 100);
    let remaining = targetCents - baseCents;
    let usedExtraCents = 0;

    // المرحلة الأولى: تعبئة جشعة بترتيب الأولوية - كل ما يفضل مساحة كافية لسلعة أعلى أولوية (زي المكرونة)، بتتضاف بأكبر عدد ممكن
    extraItems.forEach(item => {
        const priceCents = toCents(item.price);
        const maxQty = item.max ?? Infinity; // ممكن تحط سقف اختياري لأي سلعة إضافية بنفس طريقة السلع الأساسية
        const affordableQty = Math.floor(remaining / priceCents);
        const qty = Math.min(affordableQty, maxQty);

        if (qty > 0) {
            itemCounts[item.name] = (itemCounts[item.name] || 0) + qty;
            const spent = qty * priceCents;
            remaining -= spent;
            usedExtraCents += spent;
        }
    });

    // المرحلة الثانية: الباقي الصغير بعد التعبئة الجشعة نحاول نقرّبه أكتر بأصغر السلع
    const { sum: extraSum, counts: extraCounts } = findClosestCombo(remaining, extraItems);
    Object.entries(extraCounts).forEach(([name, qty]) => {
        itemCounts[name] = (itemCounts[name] || 0) + qty;
    });
    usedExtraCents += extraSum;

    const totalCents = baseCents + usedExtraCents;

    const orderedNames = [...defaultItems.map(g => g.name), ...extraItems.map(g => g.name)];
    const goodsText = orderedNames
        .filter(name => itemCounts[name])
        .map(name => `${itemCounts[name]} ${name}`)
        .join(' , ');

    return { numPeople, goodsText, totalPrice: (totalCents / 100).toFixed(2) };
}

btnCreate.addEventListener("click", () => {
    let goods;
    try {
        goods = JSON.parse(localStorage.getItem("tafreda-goods-v1")) || [];
    } catch (e) {
        alert('خطأ في قراءة بيانات السلع، تأكد من إدخالها بشكل صحيح');
        return;
    }

    if (goods.length === 0) {
        alert('من فضلك أضف السلع أولاً قبل إنشاء التفريدة');
        return;
    }

    let rows;
    try {
        rows = Prices.map((price, index) => buildRow(index + 1, price, goods));
    } catch (e) {
        alert(e.message);
        return;
    }

    const tableDiv = document.createElement('div');
    tableDiv.style.position = 'absolute';
    tableDiv.style.right = '-9999px';
    tableDiv.style.fontFamily = "'Cairo', sans-serif";
    tableDiv.style.direction = 'rtl';
    tableDiv.style.backgroundColor = '#ffffff';
    tableDiv.style.padding = '20px';
    tableDiv.style.width = '800px';

    const rowsHtml = rows.map(row => `
        <tr>
            <td style="padding:8px;color:black; text-align:center; border:1px solid #ccc;">${row.numPeople}</td>
            <td style="padding:8px;color:black; text-align:right; border:1px solid #ccc;">${row.goodsText}</td>
            <td style="padding:8px;color:black; text-align:center; border:1px solid #ccc;">${row.totalPrice}</td>
        </tr>
    `).join('');

    tableDiv.innerHTML = `
    <h2 style="text-align:center; margin-bottom:15px; color:#1e3a8a;">التفريدة</h2>
    <table style="width:100%; border-collapse:collapse; border:1px solid #ccc;">
        <colgroup>
            <col style="width:15%;">
            <col style="width:65%;">
            <col style="width:20%;">
        </colgroup>
        <thead>
            <tr style="background:#2563eb; color:white;">
                <th style="padding:10px; text-align:center; border:1px solid #1e40af;">عدد الأفراد</th>
                <th style="padding:10px; text-align:right; border:1px solid #1e40af;">السلع</th>
                <th style="padding:10px; text-align:center; border:1px solid #1e40af;">السعر</th>
            </tr>
        </thead>
        <tbody>
            ${rowsHtml}
        </tbody>
    </table>
    `;

    document.body.appendChild(tableDiv);

    html2canvas(tableDiv, {
        scale: 2,
        backgroundColor: '#ffffff'
    }).then(canvas => {
        const imgData = canvas.toDataURL('image/png');
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pageWidth = pdf.internal.pageSize.getWidth();
        const imgWidth = pageWidth - 20;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        pdf.addImage(imgData, 'PNG', 10, 10, imgWidth, imgHeight);
        pdf.save('تفريدة.pdf');
        document.body.removeChild(tableDiv);
    }).catch(err => {
        alert('حدث خطأ أثناء إنشاء الملف: ' + err.message);
        document.body.removeChild(tableDiv);
    });
});