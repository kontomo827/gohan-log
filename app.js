/* ============================================
   ごはんログ - App Logic
   ============================================ */

(function () {
    'use strict';

    // ---- Constants ----
    const STORAGE_KEY = 'gohan-log-data';
    const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

    // ---- Default Data ----
    const DEFAULT_DATA = {
        settings: {
            person1Name: 'ともき',
            person2Name: 'まい',
            pricePerMeal: 500
        },
        records: {},
        monthlyActual: {}
    };

    // ---- State ----
    let appData = null;
    let calendarDate = new Date();      // current calendar view month
    let settlementDate = new Date();    // current settlement view month
    let modalDate = null;               // currently open modal date
    let toastTimer = null;

    // ---- Data Helpers ----
    function loadData() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                appData = JSON.parse(raw);
                // Ensure structure
                if (!appData.settings) appData.settings = { ...DEFAULT_DATA.settings };
                if (!appData.records) appData.records = {};
                if (!appData.monthlyActual) appData.monthlyActual = {};
            } else {
                appData = JSON.parse(JSON.stringify(DEFAULT_DATA));
            }
        } catch (e) {
            console.error('データ読み込みエラー:', e);
            appData = JSON.parse(JSON.stringify(DEFAULT_DATA));
        }
    }

    function saveData() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
        } catch (e) {
            console.error('データ保存エラー:', e);
            showToast('⚠️ 保存に失敗しました');
        }
    }

    function getRecord(dateStr) {
        return appData.records[dateStr] || null;
    }

    function setRecord(dateStr, data) {
        if (!appData.records[dateStr]) {
            appData.records[dateStr] = {};
        }
        Object.assign(appData.records[dateStr], data, {
            updatedAt: new Date().toISOString()
        });
        saveData();
    }

    // ---- Date Helpers ----
    function todayStr() {
        return formatDateStr(new Date());
    }

    function formatDateStr(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function formatMonthStr(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        return `${y}-${m}`;
    }

    function formatDateDisplay(dateStr) {
        const d = new Date(dateStr + 'T00:00:00');
        const y = d.getFullYear();
        const m = d.getMonth() + 1;
        const day = d.getDate();
        const dow = WEEKDAYS_JA[d.getDay()];
        return `${y}年${m}月${day}日（${dow}）`;
    }

    function formatMonthDisplay(d) {
        return `${d.getFullYear()}年${d.getMonth() + 1}月`;
    }

    function getDaysInMonth(year, month) {
        return new Date(year, month + 1, 0).getDate();
    }

    function getFirstDayOfWeek(year, month) {
        return new Date(year, month, 1).getDay();
    }

    function isFutureDate(dateStr) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const target = new Date(dateStr + 'T00:00:00');
        return target > today;
    }

    function isToday(dateStr) {
        return dateStr === todayStr();
    }

    // ---- Toast ----
    function showToast(message) {
        let toast = document.querySelector('.toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.className = 'toast';
            document.body.appendChild(toast);
        }
        toast.textContent = message;
        toast.classList.add('show');

        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, 2200);
    }

    // ---- Navigation ----
    function navigateTo(pageName) {
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));

        const page = document.getElementById('page-' + pageName);
        const tab = document.querySelector(`.nav-tab[data-page="${pageName}"]`);
        if (page) page.classList.add('active');
        if (tab) tab.classList.add('active');

        // Render the target page
        switch (pageName) {
            case 'record': renderRecordPage(); break;
            case 'calendar': renderCalendar(); break;
            case 'settlement': renderSettlement(); break;
            case 'settings': renderSettings(); break;
        }
    }

    // ============================================
    // RECORD PAGE
    // ============================================

    function renderRecordPage() {
        const today = todayStr();
        const record = getRecord(today);
        const settings = appData.settings;

        // Date display
        document.getElementById('record-date-display').textContent = formatDateDisplay(today);

        // Names
        document.getElementById('name-person1').textContent = settings.person1Name;
        document.getElementById('name-person2').textContent = settings.person2Name;

        // Button states
        const btn1 = document.getElementById('btn-person1');
        const btn2 = document.getElementById('btn-person2');
        const card1 = document.getElementById('card-person1');
        const card2 = document.getElementById('card-person2');

        const p1Ate = record ? record.person1Ate : false;
        const p2Ate = record ? record.person2Ate : false;

        btn1.classList.toggle('active', p1Ate);
        btn2.classList.toggle('active', p2Ate);
        card1.classList.toggle('ate', p1Ate);
        card2.classList.toggle('ate', p2Ate);

        // Comment
        const commentEl = document.getElementById('today-comment');
        commentEl.value = record ? (record.comment || '') : '';

        // Stats
        updateTodayStats();
    }

    function updateTodayStats() {
        const now = new Date();
        const monthStr = formatMonthStr(now);
        const counts = getMonthCounts(now.getFullYear(), now.getMonth());

        const totalDays = counts.person1 + counts.person2;
        document.getElementById('stat-this-month').textContent = `${Math.max(counts.person1, counts.person2)}日`;
        const budget = (counts.person1 + counts.person2) * appData.settings.pricePerMeal;
        document.getElementById('stat-this-budget').textContent = `¥${budget.toLocaleString()}`;
    }

    function getMonthCounts(year, month) {
        let person1 = 0;
        let person2 = 0;
        const daysInMonth = getDaysInMonth(year, month);

        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const record = getRecord(dateStr);
            if (record) {
                if (record.person1Ate) person1++;
                if (record.person2Ate) person2++;
            }
        }
        return { person1, person2 };
    }

    // ============================================
    // CALENDAR PAGE
    // ============================================

    function renderCalendar() {
        const year = calendarDate.getFullYear();
        const month = calendarDate.getMonth();
        const settings = appData.settings;

        // Month label
        document.getElementById('cal-month-label').textContent = formatMonthDisplay(calendarDate);

        // Legend names
        document.getElementById('legend-p1').textContent = settings.person1Name;
        document.getElementById('legend-p2').textContent = settings.person2Name;

        // Build grid
        const grid = document.getElementById('calendar-grid');
        grid.innerHTML = '';

        const daysInMonth = getDaysInMonth(year, month);
        const firstDay = getFirstDayOfWeek(year, month);

        // Empty cells for days before 1st
        for (let i = 0; i < firstDay; i++) {
            const empty = document.createElement('div');
            empty.className = 'cal-day empty';
            grid.appendChild(empty);
        }

        // Day cells
        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const dayOfWeek = new Date(year, month, d).getDay();
            const record = getRecord(dateStr);
            const future = isFutureDate(dateStr);

            const cell = document.createElement('button');
            cell.className = 'cal-day';
            cell.type = 'button';
            if (isToday(dateStr)) cell.classList.add('today');
            if (dayOfWeek === 0) cell.classList.add('sunday');
            if (dayOfWeek === 6) cell.classList.add('saturday');
            if (future) cell.classList.add('future');

            // Day number
            const num = document.createElement('span');
            num.className = 'cal-day-number';
            num.textContent = d;
            cell.appendChild(num);

            // Dots
            const dots = document.createElement('div');
            dots.className = 'cal-day-dots';
            if (record) {
                if (record.person1Ate) {
                    const dot = document.createElement('span');
                    dot.className = 'cal-dot p1';
                    dots.appendChild(dot);
                }
                if (record.person2Ate) {
                    const dot = document.createElement('span');
                    dot.className = 'cal-dot p2';
                    dots.appendChild(dot);
                }
            }
            cell.appendChild(dots);

            // Click handler
            if (!future) {
                cell.addEventListener('click', () => openDayModal(dateStr));
            }

            grid.appendChild(cell);
        }
    }

    // ---- Modal ----
    function openDayModal(dateStr) {
        modalDate = dateStr;
        const record = getRecord(dateStr);
        const settings = appData.settings;
        const overlay = document.getElementById('modal-overlay');

        // Date
        document.getElementById('modal-date').textContent = formatDateDisplay(dateStr);

        // Names
        document.getElementById('modal-name-p1').textContent = settings.person1Name;
        document.getElementById('modal-name-p2').textContent = settings.person2Name;

        // Button states
        const btnP1 = document.getElementById('modal-btn-p1');
        const btnP2 = document.getElementById('modal-btn-p2');
        btnP1.classList.toggle('active', record ? record.person1Ate : false);
        btnP2.classList.toggle('active', record ? record.person2Ate : false);

        // Comment
        document.getElementById('modal-comment').value = record ? (record.comment || '') : '';

        overlay.classList.add('active');
    }

    function closeDayModal() {
        document.getElementById('modal-overlay').classList.remove('active');
        modalDate = null;
    }

    function saveModalRecord() {
        if (!modalDate) return;

        const btnP1 = document.getElementById('modal-btn-p1');
        const btnP2 = document.getElementById('modal-btn-p2');
        const comment = document.getElementById('modal-comment').value.trim();

        setRecord(modalDate, {
            person1Ate: btnP1.classList.contains('active'),
            person2Ate: btnP2.classList.contains('active'),
            comment: comment
        });

        showToast('✅ 保存しました');
        closeDayModal();
        renderCalendar();

        // If editing today, also update record page
        if (isToday(modalDate)) {
            renderRecordPage();
        }
    }

    // ============================================
    // SETTLEMENT PAGE
    // ============================================

    function renderSettlement() {
        const year = settlementDate.getFullYear();
        const month = settlementDate.getMonth();
        const settings = appData.settings;
        const monthKey = formatMonthStr(settlementDate);

        // Month label
        document.getElementById('settle-month-label').textContent = formatMonthDisplay(settlementDate);

        // Names
        document.getElementById('settle-name1').textContent = settings.person1Name;
        document.getElementById('settle-name2').textContent = settings.person2Name;

        // Counts
        const counts = getMonthCounts(year, month);
        document.getElementById('settle-count1').textContent = counts.person1;
        document.getElementById('settle-count2').textContent = counts.person2;

        const amount1 = counts.person1 * settings.pricePerMeal;
        const amount2 = counts.person2 * settings.pricePerMeal;
        const total = amount1 + amount2;

        document.getElementById('settle-amount1').textContent = `¥${amount1.toLocaleString()}`;
        document.getElementById('settle-amount2').textContent = `¥${amount2.toLocaleString()}`;
        document.getElementById('settle-total').textContent = `¥${total.toLocaleString()}`;

        // Actual spending
        const actualInput = document.getElementById('actual-input');
        const actualValue = appData.monthlyActual[monthKey];
        actualInput.value = actualValue !== undefined ? actualValue : '';

        // Charts
        drawBudgetVsActualChart(total, actualValue);
        drawSavingsChart();

        // History
        renderHistory();
    }

    function drawBudgetVsActualChart(budget, actual) {
        const canvas = document.getElementById('chart-budget');
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;

        // Set canvas size
        canvas.width = canvas.offsetWidth * dpr;
        canvas.height = 300 * dpr;
        ctx.scale(dpr, dpr);

        const w = canvas.offsetWidth;
        const h = 300;

        ctx.clearRect(0, 0, w, h);

        const diffEl = document.getElementById('chart-diff');

        if (budget === 0 && (actual === undefined || actual === null)) {
            ctx.fillStyle = '#8a6030';
            ctx.font = '500 14px "Noto Sans JP", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('データがありません', w / 2, h / 2);
            diffEl.textContent = '';
            return;
        }

        const actualVal = actual !== undefined && actual !== null ? actual : 0;
        const maxVal = Math.max(budget, actualVal, 1);
        const barAreaH = h - 70;
        const barWidth = Math.min(80, w * 0.2);
        const gap = 40;
        const startX = w / 2 - barWidth - gap / 2;

        // Budget bar
        const budgetH = (budget / maxVal) * barAreaH;
        const budgetGrad = ctx.createLinearGradient(0, h - 30 - budgetH, 0, h - 30);
        budgetGrad.addColorStop(0, '#fbbf24');
        budgetGrad.addColorStop(1, '#d97706');
        ctx.fillStyle = budgetGrad;
        roundedRect(ctx, startX, h - 30 - budgetH, barWidth, budgetH, 8);
        ctx.fill();

        // Actual bar
        if (actualVal > 0) {
            const actualH = (actualVal / maxVal) * barAreaH;
            const actualGrad = ctx.createLinearGradient(0, h - 30 - actualH, 0, h - 30);
            if (actualVal <= budget) {
                actualGrad.addColorStop(0, '#4ade80');
                actualGrad.addColorStop(1, '#16a34a');
            } else {
                actualGrad.addColorStop(0, '#f87171');
                actualGrad.addColorStop(1, '#dc2626');
            }
            ctx.fillStyle = actualGrad;
            roundedRect(ctx, startX + barWidth + gap, h - 30 - actualH, barWidth, actualH, 8);
            ctx.fill();

            // Actual value on bar
            ctx.fillStyle = '#fef3c7';
            ctx.font = '700 13px "Noto Sans JP", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`¥${actualVal.toLocaleString()}`, startX + barWidth + gap + barWidth / 2, h - 30 - actualH - 8);
        }

        // Budget value on bar
        ctx.fillStyle = '#fef3c7';
        ctx.font = '700 13px "Noto Sans JP", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`¥${budget.toLocaleString()}`, startX + barWidth / 2, h - 30 - budgetH - 8);

        // Labels
        ctx.fillStyle = '#5c3d18';
        ctx.font = '500 12px "Noto Sans JP", sans-serif';
        ctx.fillText('予算', startX + barWidth / 2, h - 8);
        ctx.fillText('実費', startX + barWidth + gap + barWidth / 2, h - 8);

        // Diff display
        if (actual !== undefined && actual !== null) {
            const diff = budget - actualVal;
            if (diff >= 0) {
                diffEl.textContent = `🐷 ¥${diff.toLocaleString()} の黒字！`;
                diffEl.className = 'chart-diff surplus';
            } else {
                diffEl.textContent = `⚠️ ¥${Math.abs(diff).toLocaleString()} の赤字`;
                diffEl.className = 'chart-diff deficit';
            }
        } else {
            diffEl.textContent = '実費を入力すると比較できます';
            diffEl.className = 'chart-diff';
            diffEl.style.color = '#7a6c58';
        }
    }

    function drawSavingsChart() {
        const canvas = document.getElementById('chart-savings');
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;

        canvas.width = canvas.offsetWidth * dpr;
        canvas.height = 280 * dpr;
        ctx.scale(dpr, dpr);

        const w = canvas.offsetWidth;
        const h = 280;
        ctx.clearRect(0, 0, w, h);

        const savingsEl = document.getElementById('savings-current');

        // Collect monthly data sorted chronologically
        const monthlyData = getMonthlyDataSorted();

        if (monthlyData.length === 0) {
            ctx.fillStyle = '#8a6030';
            ctx.font = '500 14px "Noto Sans JP", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('まだ精算データがありません', w / 2, h / 2);
            savingsEl.textContent = '';
            return;
        }

        // Calculate cumulative savings
        let cumulative = 0;
        const points = monthlyData.map(md => {
            cumulative += md.diff;
            return { month: md.label, savings: cumulative };
        });

        const maxSavings = Math.max(...points.map(p => Math.abs(p.savings)), 1);
        const padding = { top: 30, right: 30, bottom: 40, left: 50 };
        const plotW = w - padding.left - padding.right;
        const plotH = h - padding.top - padding.bottom;

        // Y axis: center zero if there are negative values
        const minVal = Math.min(...points.map(p => p.savings), 0);
        const maxVal = Math.max(...points.map(p => p.savings), 0);
        const range = Math.max(maxVal - minVal, 1);

        function getX(i) {
            if (points.length === 1) return padding.left + plotW / 2;
            return padding.left + (i / (points.length - 1)) * plotW;
        }

        function getY(val) {
            return padding.top + plotH - ((val - minVal) / range) * plotH;
        }

        // Zero line
        if (minVal < 0) {
            const zeroY = getY(0);
            ctx.strokeStyle = 'rgba(255,200,120,0.15)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(padding.left, zeroY);
            ctx.lineTo(w - padding.right, zeroY);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Area fill
        if (points.length > 1) {
            ctx.beginPath();
            ctx.moveTo(getX(0), getY(0));
            for (let i = 0; i < points.length; i++) {
                ctx.lineTo(getX(i), getY(points[i].savings));
            }
            ctx.lineTo(getX(points.length - 1), getY(0));
            ctx.closePath();

            const areaGrad = ctx.createLinearGradient(0, padding.top, 0, h - padding.bottom);
            const lastSavings = points[points.length - 1].savings;
            if (lastSavings >= 0) {
                areaGrad.addColorStop(0, 'rgba(34, 197, 94, 0.2)');
                areaGrad.addColorStop(1, 'rgba(34, 197, 94, 0.02)');
            } else {
                areaGrad.addColorStop(0, 'rgba(239, 68, 68, 0.02)');
                areaGrad.addColorStop(1, 'rgba(239, 68, 68, 0.2)');
            }
            ctx.fillStyle = areaGrad;
            ctx.fill();
        }

        // Line
        ctx.beginPath();
        for (let i = 0; i < points.length; i++) {
            const x = getX(i);
            const y = getY(points[i].savings);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        const lastVal = points[points.length - 1].savings;
        ctx.strokeStyle = lastVal >= 0 ? '#22c55e' : '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();

        // Data points
        for (let i = 0; i < points.length; i++) {
            const x = getX(i);
            const y = getY(points[i].savings);
            const color = points[i].savings >= 0 ? '#22c55e' : '#ef4444';

            ctx.beginPath();
            ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Value label on last point
            if (i === points.length - 1) {
                ctx.fillStyle = '#1c1208';
                ctx.font = '700 12px "Noto Sans JP", sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(`¥${points[i].savings.toLocaleString()}`, x, y - 14);
            }
        }

        // X axis labels
        ctx.fillStyle = '#8a6030';
        ctx.font = '400 10px "Noto Sans JP", sans-serif';
        ctx.textAlign = 'center';
        for (let i = 0; i < points.length; i++) {
            const x = getX(i);
            // Show every label if few, otherwise skip some
            if (points.length <= 8 || i % Math.ceil(points.length / 8) === 0 || i === points.length - 1) {
                ctx.fillText(points[i].month, x, h - padding.bottom + 18);
            }
        }

        // Current savings display
        savingsEl.textContent = `現在の累計貯金: ¥${cumulative.toLocaleString()}`;
        savingsEl.style.color = cumulative >= 0 ? '#22c55e' : '#ef4444';
    }

    function getMonthlyDataSorted() {
        const result = [];
        const months = Object.keys(appData.monthlyActual).sort();

        for (const monthKey of months) {
            const [y, m] = monthKey.split('-').map(Number);
            const counts = getMonthCounts(y, m - 1);
            const budget = (counts.person1 + counts.person2) * appData.settings.pricePerMeal;
            const actual = appData.monthlyActual[monthKey];
            const diff = budget - actual;
            result.push({
                key: monthKey,
                label: `${m}月`,
                budget,
                actual,
                diff
            });
        }

        return result;
    }

    function renderHistory() {
        const list = document.getElementById('history-list');
        const monthlyData = getMonthlyDataSorted();

        if (monthlyData.length === 0) {
            list.innerHTML = '<div class="history-empty">まだ精算データがありません</div>';
            return;
        }

        list.innerHTML = '';

        // Show in reverse chronological order
        for (let i = monthlyData.length - 1; i >= 0; i--) {
            const md = monthlyData[i];
            const item = document.createElement('div');
            item.className = 'history-item';

            const diffClass = md.diff >= 0 ? 'surplus' : 'deficit';
            const diffSign = md.diff >= 0 ? '+' : '';

            item.innerHTML = `
                <div class="history-month">${md.key.replace('-', '年')}月</div>
                <div class="history-detail">
                    <div class="history-budget">予算 ¥${md.budget.toLocaleString()} / 実費 ¥${md.actual.toLocaleString()}</div>
                    <div class="history-actual ${diffClass}">${diffSign}¥${md.diff.toLocaleString()}</div>
                </div>
            `;
            list.appendChild(item);
        }
    }

    // ============================================
    // SETTINGS PAGE
    // ============================================

    function renderSettings() {
        const settings = appData.settings;
        document.getElementById('setting-name1').value = settings.person1Name;
        document.getElementById('setting-name2').value = settings.person2Name;
        document.getElementById('setting-price').value = settings.pricePerMeal;
    }

    function saveSettings() {
        const name1 = document.getElementById('setting-name1').value.trim();
        const name2 = document.getElementById('setting-name2').value.trim();
        const price = parseInt(document.getElementById('setting-price').value, 10);

        if (!name1 || !name2) {
            showToast('⚠️ 名前を入力してください');
            return;
        }
        if (isNaN(price) || price <= 0) {
            showToast('⚠️ 金額を正しく入力してください');
            return;
        }

        appData.settings.person1Name = name1;
        appData.settings.person2Name = name2;
        appData.settings.pricePerMeal = price;
        saveData();
        showToast('✅ 設定を保存しました');
    }

    function exportData() {
        const json = JSON.stringify(appData, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `gohan-log-backup-${todayStr()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('📤 エクスポートしました');
    }

    function importData(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const imported = JSON.parse(e.target.result);
                if (imported.settings && imported.records) {
                    appData = imported;
                    if (!appData.monthlyActual) appData.monthlyActual = {};
                    saveData();
                    showToast('📥 インポートしました');
                    navigateTo('record');
                } else {
                    showToast('⚠️ 無効なデータです');
                }
            } catch (err) {
                showToast('⚠️ ファイルの読み込みに失敗しました');
            }
        };
        reader.readAsText(file);
    }

    function deleteAllData() {
        if (confirm('本当にすべてのデータを削除しますか？\nこの操作は取り消せません。')) {
            if (confirm('最終確認：本当に削除しますか？')) {
                localStorage.removeItem(STORAGE_KEY);
                appData = JSON.parse(JSON.stringify(DEFAULT_DATA));
                saveData();
                showToast('🗑️ すべてのデータを削除しました');
                navigateTo('record');
            }
        }
    }

    // ---- Canvas Helpers ----
    function roundedRect(ctx, x, y, w, h, r) {
        if (h <= 0) return;
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    // ============================================
    // EVENT LISTENERS
    // ============================================

    function setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                navigateTo(tab.dataset.page);
            });
        });

        // Record page - toggle buttons
        document.getElementById('btn-person1').addEventListener('click', () => {
            const btn = document.getElementById('btn-person1');
            const card = document.getElementById('card-person1');
            const isActive = btn.classList.toggle('active');
            card.classList.toggle('ate', isActive);

            btn.classList.add('bounce');
            setTimeout(() => btn.classList.remove('bounce'), 500);

            setRecord(todayStr(), { person1Ate: isActive });
            updateTodayStats();
            showToast(isActive ? '🍚 食べた！' : '🙅 食べてない');
        });

        document.getElementById('btn-person2').addEventListener('click', () => {
            const btn = document.getElementById('btn-person2');
            const card = document.getElementById('card-person2');
            const isActive = btn.classList.toggle('active');
            card.classList.toggle('ate', isActive);

            btn.classList.add('bounce');
            setTimeout(() => btn.classList.remove('bounce'), 500);

            setRecord(todayStr(), { person2Ate: isActive });
            updateTodayStats();
            showToast(isActive ? '🍚 食べた！' : '🙅 食べてない');
        });

        // Comment auto-save (debounced)
        let commentTimer = null;
        document.getElementById('today-comment').addEventListener('input', (e) => {
            if (commentTimer) clearTimeout(commentTimer);
            commentTimer = setTimeout(() => {
                setRecord(todayStr(), { comment: e.target.value.trim() });
            }, 800);
        });

        // Calendar navigation
        document.getElementById('btn-prev-month').addEventListener('click', () => {
            calendarDate.setMonth(calendarDate.getMonth() - 1);
            renderCalendar();
        });

        document.getElementById('btn-next-month').addEventListener('click', () => {
            calendarDate.setMonth(calendarDate.getMonth() + 1);
            renderCalendar();
        });

        // Modal
        document.getElementById('modal-close').addEventListener('click', closeDayModal);
        document.getElementById('modal-overlay').addEventListener('click', (e) => {
            if (e.target === e.currentTarget) closeDayModal();
        });

        document.getElementById('modal-btn-p1').addEventListener('click', () => {
            const btn = document.getElementById('modal-btn-p1');
            btn.classList.toggle('active');
            btn.classList.add('bounce');
            setTimeout(() => btn.classList.remove('bounce'), 500);
        });

        document.getElementById('modal-btn-p2').addEventListener('click', () => {
            const btn = document.getElementById('modal-btn-p2');
            btn.classList.toggle('active');
            btn.classList.add('bounce');
            setTimeout(() => btn.classList.remove('bounce'), 500);
        });

        document.getElementById('modal-save').addEventListener('click', saveModalRecord);

        // Settlement navigation
        document.getElementById('btn-settle-prev').addEventListener('click', () => {
            settlementDate.setMonth(settlementDate.getMonth() - 1);
            renderSettlement();
        });

        document.getElementById('btn-settle-next').addEventListener('click', () => {
            settlementDate.setMonth(settlementDate.getMonth() + 1);
            renderSettlement();
        });

        // Save actual spending
        document.getElementById('btn-save-actual').addEventListener('click', () => {
            const val = parseInt(document.getElementById('actual-input').value, 10);
            const monthKey = formatMonthStr(settlementDate);
            if (isNaN(val) || val < 0) {
                showToast('⚠️ 金額を正しく入力してください');
                return;
            }
            appData.monthlyActual[monthKey] = val;
            saveData();
            showToast('✅ 実費を保存しました');
            renderSettlement();
        });

        // Settings
        document.getElementById('btn-save-settings').addEventListener('click', saveSettings);
        document.getElementById('btn-export').addEventListener('click', exportData);
        document.getElementById('btn-import').addEventListener('click', () => {
            document.getElementById('import-file').click();
        });
        document.getElementById('import-file').addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                importData(e.target.files[0]);
                e.target.value = '';
            }
        });
        document.getElementById('btn-delete-all').addEventListener('click', deleteAllData);

        // Resize handler for charts
        let resizeTimer = null;
        window.addEventListener('resize', () => {
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                const activePage = document.querySelector('.page.active');
                if (activePage && activePage.id === 'page-settlement') {
                    renderSettlement();
                }
            }, 250);
        });
    }

    // ============================================
    // INIT
    // ============================================

    function init() {
        loadData();
        setupEventListeners();
        navigateTo('record');
    }

    // Start
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
