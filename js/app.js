// ============================================================
// app.js — Main Application (CÓ FULL CONTROL - FIXED)
// ============================================================

import { HEROES, getHeroById, getHeroByName } from './heroData.js';
import {
    loadAllData,
    getRankStats,
    getTournamentStats,
    getManualStats,
    getCounters,
    getSynergies,
    getDataState,
    isDataLoaded,
    getAvailablePatches,
} from './dataLoader.js';
import {
    initDraft,
    getDraftState,
    createDraftState,
    GLOBAL_ACTIONS,
    RANK_ACTIONS,
} from './draft.js';
import {
    getRecommendations,
    getBanRecommendations,
    getPickRecommendations,
    calculateDraftScore,
    analyzeTeamComposition,
    whatIfAnalysis,
    scoreHero,
} from './draftEngine.js';

// ============================================================
// DOM REFS
// ============================================================

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const dom = {
    modeBtns: $$('.mode-btn'),
    patchSelect: $('#patchSelect'),
    sideSelect: $('#sideSelect'),
    formatSelect: $('#formatSelect'),
    sandboxToggle: $('#sandboxMode'),

    phaseDisplay: $('#phaseDisplay'),
    turnDisplay: $('#turnDisplay'),
    gameDisplay: $('#gameDisplay'),

    blueScore: $('#blueScore'),
    redScore: $('#redScore'),

    heroSlots: $$('.hero-slot'),
    banSlots: $$('.ban-slot'),

    actionBan: $('#actionBan'),
    actionPick: $('#actionPick'),
    actionSkip: $('#actionSkip'),
    actionUndo: $('#actionUndo'),
    actionReset: $('#actionReset'),
    actionNewGame: $('#actionNewGame'),

    recList: $('#recList'),
    explanationContent: $('#explanationContent'),
    confidenceBadge: $('#confidenceBadge'),

    yourScore: $('#yourScore'),
    enemyScore: $('#enemyScore'),
    advantageScore: $('#advantageScore'),

    whatifInput: $('#whatifInput'),
    whatifBtn: $('#whatifBtn'),
    whatifResult: $('#whatifResult'),

    poolGrid: $('#poolGrid'),
};

// ============================================================
// STATE
// ============================================================

let appState = {
    mode: 'rank',
    side: 'blue',
    patch: 'latest',
    format: null,
    sandboxMode: false,
    allHeroIds: HEROES.map(h => h.id),
};

let selectedHeroId = null;

// ============================================================
// ESCAPE HTML
// ============================================================

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ============================================================
// HIGHLIGHT SELECTED HERO
// ============================================================

function highlightSelectedHero(heroId) {
    document.querySelectorAll('.pool-tag.selected').forEach(el => {
        el.classList.remove('selected');
        el.style.borderColor = '';
        el.style.background = '';
    });

    if (!heroId) {
        selectedHeroId = null;
        return;
    }

    const tags = document.querySelectorAll('.pool-tag');
    tags.forEach(tag => {
        const name = tag.textContent.trim();
        const hero = getHeroByName(name);
        if (hero && hero.id === heroId) {
            tag.classList.add('selected');
            tag.style.borderColor = 'var(--gold-color)';
            tag.style.background = 'rgba(245, 158, 11, 0.15)';
            selectedHeroId = heroId;
        }
    });
}

// ============================================================
// INIT
// ============================================================

async function initApp() {
    console.log('[App] Initializing...');

    await loadAllData();

    if (!isDataLoaded()) {
        console.warn('[App] Data loading incomplete.');
    }

    populatePatches();
    populateFormats();

    const state = initDraft(
        appState.mode,
        appState.side,
        appState.format,
        appState.allHeroIds,
        appState.patch
    );

    setupEventListeners();
    updateUI();

    console.log('[App] Initialization complete.');
}

// ============================================================
// UI SETUP
// ============================================================

function populatePatches() {
    const patches = getAvailablePatches();
    const select = dom.patchSelect;
    select.innerHTML = '<option value="latest">Latest</option>';
    patches.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p;
        opt.textContent = p;
        select.appendChild(opt);
    });
}

function populateFormats() {
    const select = dom.formatSelect;
    if (!select) return;
    select.innerHTML = `
        <option value="">--</option>
        <option value="BO3">BO3</option>
        <option value="BO5">BO5</option>
    `;
}

function setupEventListeners() {
    // Mode switch
    dom.modeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            dom.modeBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            appState.mode = btn.dataset.mode;
            resetDraft();
        });
    });

    // Side select
    dom.sideSelect.addEventListener('change', (e) => {
        appState.side = e.target.value;
        resetDraft();
    });

    // Patch select
    dom.patchSelect.addEventListener('change', (e) => {
        appState.patch = e.target.value;
        const state = getDraftState();
        state.setPatch(appState.patch);
        updateRecommendations();
    });

    // Format select
    if (dom.formatSelect) {
        dom.formatSelect.addEventListener('change', (e) => {
            appState.format = e.target.value || null;
            resetDraft();
        });
    }

    // FULL CONTROL toggle
    dom.sandboxToggle.addEventListener('change', (e) => {
        appState.sandboxMode = e.target.checked;
        updateActionButtons();
        updateRecommendations();
        dom.whatifResult.textContent = appState.sandboxMode 
            ? '🎮 FULL CONTROL: Bạn có thể điều khiển cả 2 team!' 
            : '🔒 Normal Mode: Chỉ điều khiển team của bạn.';
    });

    // Action buttons
    dom.actionBan.addEventListener('click', () => {
        const heroId = dom.actionBan.dataset.heroId || null;
        handleAction('ban', heroId);
    });

    dom.actionPick.addEventListener('click', () => {
        const heroId = dom.actionPick.dataset.heroId || null;
        handleAction('pick', heroId);
    });

    dom.actionSkip.addEventListener('click', handleSkipBan);
    dom.actionUndo.addEventListener('click', handleUndo);
    dom.actionReset.addEventListener('click', resetDraft);
    dom.actionNewGame.addEventListener('click', handleNewGame);

    // What-if
    dom.whatifBtn.addEventListener('click', handleWhatIf);
    dom.whatifInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleWhatIf();
    });

    // ============================================================
    // CÁCH A: Click vào Recommendation
    // ============================================================
    dom.recList.addEventListener('click', (e) => {
        const item = e.target.closest('.rec-item');
        if (!item) return;
        const heroId = item.dataset.heroId;
        if (!heroId) return;

        const state = getDraftState();
        const currentTeam = state.getCurrentTeam();

        // Sandbox mode: cho phép action không cần đúng lượt
        const isMyTurn = currentTeam === appState.side || appState.sandboxMode;

        if (!isMyTurn) {
            dom.whatifResult.textContent = `⚠️ Đang đến lượt của ${currentTeam?.toUpperCase()}. Bật FULL CONTROL để điều khiển cả 2 team.`;
            return;
        }

        // Hiển thị explanation khi click
        const explanation = item.dataset.explanation;
        if (explanation) {
            try {
                const parsed = JSON.parse(explanation);
                if (parsed.summary) {
                    dom.explanationContent.innerHTML = `
                        <strong>${escapeHtml(parsed.summary)}</strong>
                        ${parsed.details && parsed.details.length > 0 ? `
                            <ul style="margin-top: 6px; font-size: 0.75rem; color: var(--text-secondary); list-style: none; padding: 0;">
                                ${parsed.details.map(d => `
                                    <li style="padding: 2px 0;">
                                        <span style="color: var(--text-muted);">${escapeHtml(d.factor)}:</span>
                                        ${escapeHtml(d.description)}
                                    </li>
                                `).join('')}
                            </ul>
                        ` : ''}
                    `;
                }
            } catch (e) {}
        }

        const actionType = state.getCurrentActionType();
        if (actionType === 'ban') {
            dom.actionBan.dataset.heroId = heroId;
            highlightSelectedHero(heroId);
            handleAction('ban', heroId);
        } else if (actionType === 'pick') {
            dom.actionPick.dataset.heroId = heroId;
            highlightSelectedHero(heroId);
            handleAction('pick', heroId);
        }
    });

    // ============================================================
    // CÁCH B: Click vào Available Heroes
    // ============================================================
    dom.poolGrid.addEventListener('click', (e) => {
        const tag = e.target.closest('.pool-tag');
        if (!tag) return;

        const heroName = tag.textContent.trim();
        const hero = getHeroByName(heroName);
        if (!hero) return;

        const state = getDraftState();
        const currentTeam = state.getCurrentTeam();

        // Sandbox mode: cho phép action không cần đúng lượt
        const isMyTurn = currentTeam === appState.side || appState.sandboxMode;

        if (!isMyTurn) {
            dom.whatifResult.textContent = `⚠️ Đang đến lượt của ${currentTeam?.toUpperCase()}. Bật FULL CONTROL để điều khiển cả 2 team.`;
            return;
        }

        if (!state.isHeroAvailable(hero.id)) {
            dom.whatifResult.textContent = `⚠️ ${hero.name} không khả dụng (đã bị ban/pick).`;
            return;
        }

        const actionType = state.getCurrentActionType();
        if (actionType === 'ban') {
            dom.actionBan.dataset.heroId = hero.id;
            highlightSelectedHero(hero.id);
            dom.whatifResult.textContent = `✅ Đã chọn ${hero.name} để BAN. Nhấn nút BAN để xác nhận.`;
        } else if (actionType === 'pick') {
            dom.actionPick.dataset.heroId = hero.id;
            highlightSelectedHero(hero.id);
            dom.whatifResult.textContent = `✅ Đã chọn ${hero.name} để PICK. Nhấn nút PICK để xác nhận.`;
        } else {
            dom.whatifResult.textContent = `⏳ Hiện không phải lượt Ban/Pick.`;
        }
    });

    // ============================================================
    // PHÍM TẮT
    // ============================================================
    document.addEventListener('keydown', (e) => {
        const state = getDraftState();
        const isMyTurn = state.getCurrentTeam() === appState.side || appState.sandboxMode;

        if ((e.key === 'b' || e.key === 'B') && isMyTurn) {
            if (!dom.actionBan.disabled) {
                const heroId = dom.actionBan.dataset.heroId || null;
                handleAction('ban', heroId);
            }
        } else if ((e.key === 'p' || e.key === 'P') && isMyTurn) {
            if (!dom.actionPick.disabled) {
                const heroId = dom.actionPick.dataset.heroId || null;
                handleAction('pick', heroId);
            }
        } else if (e.key === 'z' || e.key === 'Z') {
            handleUndo();
        } else if (e.key === 'r' || e.key === 'R') {
            resetDraft();
        } else if (e.key === 'n' || e.key === 'N') {
            handleNewGame();
        }
    });
}

// ============================================================
// DRAFT ACTIONS (FIXED - SỬA LỖI FULL CONTROL)
// ============================================================

function handleAction(type, heroId) {
    const state = getDraftState();
    const currentAction = state.getCurrentAction();

    if (!currentAction) {
        alert('Không có action hiện tại.');
        return;
    }

    if (currentAction.actionType !== type) {
        alert(`Hiện tại đang ở lượt ${currentAction.actionType}, không thể ${type}.`);
        return;
    }

    const currentTeam = state.getCurrentTeam();

    // Sandbox mode: cho phép action dù không đúng lượt
    const isMyTurn = currentTeam === appState.side || appState.sandboxMode;

    if (!isMyTurn) {
        alert(`Đang đến lượt của ${currentTeam.toUpperCase()}. Bật FULL CONTROL để điều khiển cả 2 team.`);
        return;
    }

    if (type === 'ban') {
        if (!heroId && state.mode === 'global') {
            alert('Global mode không được skip ban! Vui lòng chọn hero.');
            return;
        }
        if (!heroId && state.mode === 'rank') {
            if (!confirm('Bỏ qua ban slot này?')) return;
        }
    }

    if (type === 'pick' && !heroId) {
        alert('Vui lòng chọn hero để pick!');
        return;
    }

    // FIXED: Truyền currentTeam để performAction biết ai đang action
    const success = state.performAction(heroId, currentTeam);
    if (!success) {
        alert('Không thể thực hiện action. Vui lòng kiểm tra lại.');
        return;
    }

    // Clear selection
    dom.actionBan.dataset.heroId = '';
    dom.actionPick.dataset.heroId = '';
    selectedHeroId = null;
    highlightSelectedHero(null);

    updateUI();

    if (state.isDraftComplete()) {
        showFinalAnalysis();
    }
}

function handleSkipBan() {
    const state = getDraftState();
    const currentAction = state.getCurrentAction();

    if (!currentAction) return;
    if (currentAction.actionType !== 'ban') {
        alert('Hiện tại không phải lượt ban!');
        return;
    }
    if (state.mode === 'global') {
        alert('Global mode không được skip ban!');
        return;
    }

    const currentTeam = state.getCurrentTeam();
    const isMyTurn = currentTeam === appState.side || appState.sandboxMode;

    if (!isMyTurn) {
        alert(`Đang đến lượt của ${currentTeam.toUpperCase()}. Bật FULL CONTROL để skip.`);
        return;
    }

    const success = state.performAction(null, currentTeam);
    if (success) updateUI();
}

function handleUndo() {
    const state = getDraftState();
    const success = state.undo();
    if (success) {
        selectedHeroId = null;
        highlightSelectedHero(null);
        updateUI();
        dom.explanationContent.textContent = 'Đã undo hành động cuối.';
    }
}

function resetDraft() {
    const state = initDraft(
        appState.mode,
        appState.side,
        appState.format,
        appState.allHeroIds,
        appState.patch
    );
    selectedHeroId = null;
    highlightSelectedHero(null);
    updateUI();
    dom.explanationContent.textContent = 'Draft đã được reset.';
    dom.recList.innerHTML = '<div class="rec__empty">Chưa có dữ liệu draft</div>';
}

function handleNewGame() {
    const state = getDraftState();

    if (state.mode !== 'global') {
        alert('New Game chỉ khả dụng ở Global mode.');
        return;
    }

    if (!state.canStartNewGame()) {
        if (state.isSeriesComplete) {
            alert('Series đã hoàn thành!');
        } else if (!state.isComplete) {
            alert('Game hiện tại chưa hoàn thành! Hoàn thành draft trước khi bắt đầu game mới.');
        } else {
            alert('Không thể bắt đầu game mới.');
        }
        return;
    }

    const success = state.startNewGame();
    if (success) {
        selectedHeroId = null;
        highlightSelectedHero(null);
        updateUI();
        dom.explanationContent.textContent = `Bắt đầu Game ${state.currentGame}`;
        dom.recList.innerHTML = '<div class="rec__empty">Chưa có dữ liệu draft</div>';
    }
}

// ============================================================
// WHAT-IF
// ============================================================

function handleWhatIf() {
    const input = dom.whatifInput.value.trim();
    if (!input) {
        dom.whatifResult.textContent = 'Ví dụ: Ban "Thorne" hoặc Pick "Murad"';
        return;
    }

    const state = getDraftState();
    const currentAction = state.getCurrentAction();
    if (!currentAction) {
        dom.whatifResult.textContent = 'Draft đã hoàn thành.';
        return;
    }

    let type = null;
    let heroName = null;

    const banMatch = input.match(/ban\s*["']?([^"']+)["']?/i);
    const pickMatch = input.match(/pick\s*["']?([^"']+)["']?/i);

    if (banMatch) {
        type = 'ban';
        heroName = banMatch[1].trim();
    } else if (pickMatch) {
        type = 'pick';
        heroName = pickMatch[1].trim();
    } else {
        dom.whatifResult.textContent = 'Dùng: Ban "HeroName" hoặc Pick "HeroName"';
        return;
    }

    const hero = getHeroByName(heroName);
    if (!hero) {
        dom.whatifResult.textContent = `Không tìm thấy hero "${escapeHtml(heroName)}".`;
        return;
    }

    const result = whatIfAnalysis(state, type, hero.id);
    dom.whatifResult.innerHTML = `
        <div style="font-size: 0.85rem;">
            ${escapeHtml(result.message)}
            ${result.reason ? `<br><span style="color: var(--text-muted); font-size: 0.75rem;">${escapeHtml(result.reason)}</span>` : ''}
            ${result.scoreChange !== undefined ? `<br><span style="color: ${result.scoreChange > 0 ? 'var(--green-color)' : 'var(--red-color)'};">Score change: ${result.scoreChange > 0 ? '+' : ''}${result.scoreChange}</span>` : ''}
            ${result.explanation && result.explanation.summary ? `
                <br><span style="color: var(--text-secondary); font-size: 0.7rem;">${escapeHtml(result.explanation.summary)}</span>
            ` : ''}
        </div>
    `;
}

// ============================================================
// UI UPDATE
// ============================================================

function updateUI() {
    const state = getDraftState();

    dom.phaseDisplay.textContent = `PHASE: ${state.phase.toUpperCase()}`;
    dom.turnDisplay.textContent = state.getStatusText();
    dom.gameDisplay.textContent = `GAME: ${state.currentGame}`;

    updateTeamPanel('blue');
    updateTeamPanel('red');
    updateBanSlots('blue');
    updateBanSlots('red');
    updateActionButtons();
    updateRecommendations();
    updateDraftScores();
    updateHeroPool();
    updateConfidence();
}

// ============================================================
// updateTeamPanel — HIỂN THỊ HERO DẠNG VUÔNG
// ============================================================

function updateTeamPanel(team) {
    const state = getDraftState();
    const picks = state.getTeamPicks(team);
    
    // Lấy container chứa các hero slot
    const playersContainer = document.getElementById(`${team}Players`);
    if (!playersContainer) return;

    // Xóa tất cả các row cũ
    playersContainer.innerHTML = '';

    if (picks.length === 0) {
        // Hiển thị placeholder nếu chưa có pick
        for (let i = 0; i < 5; i++) {
            const row = document.createElement('div');
            row.className = 'player-row';
            row.innerHTML = `
                <span class="player-label">${i + 1}</span>
                <div class="hero-slot empty" data-team="${team}" data-index="${i}">
                    <span style="color: var(--text-muted); font-size: 0.5rem;">—</span>
                </div>
            `;
            playersContainer.appendChild(row);
        }
        // Cập nhật score
        const scoreEl = team === 'blue' ? dom.blueScore : dom.redScore;
        scoreEl.textContent = '--';
        return;
    }

    // Hiển thị từng pick theo đúng thứ tự
    picks.forEach((heroId, index) => {
        const hero = getHeroById(heroId);
        const row = document.createElement('div');
        row.className = 'player-row';
        
        // Label hiển thị số thứ tự pick
        const label = document.createElement('span');
        label.className = 'player-label';
        label.textContent = `#${index + 1}`;
        label.style.cssText = `
            font-size: 0.55rem;
            text-transform: uppercase;
            color: var(--gold-color);
            width: 28px;
            flex-shrink: 0;
            text-align: center;
            font-weight: 700;
        `;

        // Tạo hero slot vuông
        const slot = document.createElement('div');
        slot.className = 'hero-slot filled';
        slot.dataset.team = team;
        slot.dataset.index = index;
        slot.dataset.heroId = heroId;
        slot.style.cssText = `
            position: relative;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 56px;
            height: 56px;
            min-width: 56px;
            max-width: 56px;
            border: 2px solid var(--gold-color);
            border-radius: 6px;
            background: var(--bg-hover);
            flex-shrink: 0;
        `;

        if (hero) {
            // Thêm ảnh nền
            if (hero.image) {
                slot.style.backgroundImage = `url('${hero.image}')`;
                slot.style.backgroundSize = 'cover';
                slot.style.backgroundPosition = 'center';
            }
            
            // Tên hero (hiển thị ngắn gọn)
            const nameSpan = document.createElement('span');
            nameSpan.className = 'hero-name';
            // Lấy tên ngắn nếu quá dài
            let displayName = hero.name;
            if (displayName.length > 8) {
                displayName = displayName.substring(0, 6) + '..';
            }
            nameSpan.textContent = displayName;
            nameSpan.style.cssText = `
                text-shadow: 0 0 8px rgba(0,0,0,0.95);
                background: rgba(0,0,0,0.6);
                padding: 2px 4px;
                border-radius: 3px;
                z-index: 1;
                font-weight: 600;
                font-size: 0.55rem;
                color: #fff;
                text-align: center;
                max-width: 90%;
                line-height: 1.2;
            `;
            slot.appendChild(nameSpan);

            // Số thứ tự pick (góc trên phải)
            const orderSpan = document.createElement('span');
            orderSpan.textContent = `#${index + 1}`;
            orderSpan.style.cssText = `
                position: absolute;
                top: 2px;
                right: 3px;
                font-size: 0.4rem;
                color: var(--gold-color);
                background: rgba(0,0,0,0.85);
                padding: 0 4px;
                border-radius: 3px;
                z-index: 1;
                font-weight: 700;
            `;
            slot.appendChild(orderSpan);

            // Hiển thị role (góc dưới)
            const roleSpan = document.createElement('span');
            const roles = hero.roles.join('/');
            roleSpan.textContent = roles;
            roleSpan.style.cssText = `
                position: absolute;
                bottom: 2px;
                left: 50%;
                transform: translateX(-50%);
                font-size: 0.35rem;
                color: var(--text-muted);
                background: rgba(0,0,0,0.75);
                padding: 0 4px;
                border-radius: 2px;
                z-index: 1;
                white-space: nowrap;
                max-width: 90%;
                overflow: hidden;
                text-overflow: ellipsis;
            `;
            slot.appendChild(roleSpan);
        } else {
            slot.textContent = '?';
            slot.style.color = 'var(--text-muted)';
        }

        row.appendChild(label);
        row.appendChild(slot);
        playersContainer.appendChild(row);
    });

    // Cập nhật score
    const enemyTeam = team === 'blue' ? 'red' : 'blue';
    const enemyPicks = state.getTeamPicks(enemyTeam);
    const score = calculateDraftScore(picks, state.mode, state.getCurrentPatch(), enemyPicks);
    const scoreEl = team === 'blue' ? dom.blueScore : dom.redScore;
    scoreEl.textContent = picks.length > 0 ? `${score}/100` : '--';
}

// ============================================================
// updateBanSlots — BAN CŨNG DẠNG VUÔNG
// ============================================================

function updateBanSlots(team) {
    const state = getDraftState();
    const slots = document.querySelectorAll(`.ban-slot[data-team="${team}"]`);
    const banSlots = state.banSlots.filter(s => s.team === team);

    slots.forEach((slot, index) => {
        const banData = banSlots[index] || null;
        const heroId = banData ? banData.heroId : null;
        
        // Reset slot
        slot.className = 'ban-slot';
        slot.dataset.heroId = heroId || '';
        slot.textContent = '';
        slot.style.backgroundImage = '';
        slot.style.backgroundSize = 'cover';
        slot.style.backgroundPosition = 'center';
        slot.style.display = 'flex';
        slot.style.alignItems = 'center';
        slot.style.justifyContent = 'center';
        slot.style.position = 'relative';
        slot.style.overflow = 'hidden';
        slot.style.width = '44px';
        slot.style.height = '44px';
        slot.style.minWidth = '44px';
        slot.style.maxWidth = '44px';
        slot.style.borderRadius = '6px';
        slot.style.flexShrink = '0';

        if (heroId) {
            const hero = getHeroById(heroId);
            if (hero) {
                slot.classList.add('filled');
                // Hiển thị hình ảnh
                if (hero.image) {
                    slot.style.backgroundImage = `url('${hero.image}')`;
                    slot.style.backgroundSize = 'cover';
                    slot.style.backgroundPosition = 'center';
                }
                slot.style.border = '2px solid var(--red-color)';
                slot.title = hero.name;
                
                // Thêm chữ BAN ở góc dưới
                const banLabel = document.createElement('span');
                banLabel.textContent = 'BAN';
                banLabel.style.cssText = `
                    position: absolute;
                    bottom: 2px;
                    left: 50%;
                    transform: translateX(-50%);
                    font-size: 0.35rem;
                    color: var(--red-color);
                    background: rgba(0,0,0,0.85);
                    padding: 0 4px;
                    border-radius: 2px;
                    font-weight: 700;
                    letter-spacing: 0.5px;
                    white-space: nowrap;
                `;
                slot.appendChild(banLabel);
            }
        } else {
            slot.textContent = '◻';
            slot.style.border = '1px solid var(--border-color)';
            slot.style.color = 'var(--text-muted)';
            slot.style.fontSize = '0.8rem';
            slot.style.display = 'flex';
            slot.style.alignItems = 'center';
            slot.style.justifyContent = 'center';
        }
    });
}

// ============================================================
// updateActionButtons — CÓ FULL CONTROL
// ============================================================

function updateActionButtons() {
    const state = getDraftState();
    const currentAction = state.getCurrentAction();
    const currentTeam = state.getCurrentTeam();

    // Sandbox mode: cho phép action dù không đúng lượt
    const isMyTurn = currentTeam === appState.side || appState.sandboxMode;

    if (!currentAction || state.isDraftComplete()) {
        dom.actionBan.disabled = true;
        dom.actionPick.disabled = true;
        dom.actionSkip.disabled = true;
        dom.actionNewGame.disabled = true;
        return;
    }

    const isBan = currentAction.actionType === 'ban';
    const isPick = currentAction.actionType === 'pick';

    dom.actionBan.disabled = !(isBan && isMyTurn);
    dom.actionPick.disabled = !(isPick && isMyTurn);
    dom.actionSkip.disabled = !(isBan && isMyTurn && state.mode === 'rank');
    dom.actionNewGame.disabled = !state.canStartNewGame();

    // Hiển thị team đang điều khiển
    const actionTeam = currentAction.team.toUpperCase();
    const controlLabel = appState.sandboxMode ? '🎮' : (currentTeam === appState.side ? '▶' : '⏳');

    dom.actionBan.textContent = isBan ? `${controlLabel} BAN (${actionTeam})` : 'BAN';
    dom.actionPick.textContent = isPick ? `${controlLabel} PICK (${actionTeam})` : 'PICK';

    dom.actionBan.dataset.heroId = '';
    dom.actionPick.dataset.heroId = '';
}

// ============================================================
// updateRecommendations — CÓ FULL CONTROL
// ============================================================

function updateRecommendations() {
    const state = getDraftState();
    const currentAction = state.getCurrentAction();

    if (!currentAction || state.isDraftComplete()) {
        dom.recList.innerHTML = '<div class="rec__empty">Draft đã hoàn thành</div>';
        return;
    }

    const currentTeam = state.getCurrentTeam();
    const isMyTurn = currentTeam === appState.side || appState.sandboxMode;

    if (!isMyTurn) {
        const modeText = appState.sandboxMode ? '🎮 FULL CONTROL' : `⏳ Đang đến lượt ${currentTeam?.toUpperCase()}`;
        dom.recList.innerHTML = `<div class="rec__empty">${modeText}</div>`;
        return;
    }

    const isBan = currentAction.actionType === 'ban';
    let recs = [];

    if (isBan) {
        recs = getBanRecommendations(state, 5);
    } else {
        recs = getPickRecommendations(state, 5);
    }

    if (recs.length === 0) {
        dom.recList.innerHTML = '<div class="rec__empty">Không có recommendation</div>';
        return;
    }

    const labels = ['#1 Best', '#2 Alternative', '#3 Safe', '#4 Counter', '#5 Comfort'];
    let html = '';

    recs.forEach((rec, index) => {
        const badgeClass = index === 0 ? 'best' :
            rec.counter > 70 ? 'counter' :
            rec.synergy > 70 ? 'synergy' : '';

        const detail = isBan ?
            `Threat: ${rec.threat || 'N/A'}` :
            `Role: ${rec.role || 'N/A'} | Synergy: ${rec.synergy || 0} | Counter: ${rec.counter || 0}`;

        const explanationJson = rec.explanation ? JSON.stringify(rec.explanation) : '';
        const hero = getHeroById(rec.heroId);
        const heroImage = hero?.image || '';

        html += `
            <div class="rec-item" 
                 data-hero-id="${escapeHtml(rec.heroId)}"
                 data-explanation="${escapeHtml(explanationJson)}"
                 title="Click để xem giải thích chi tiết">
                <span class="rank">${escapeHtml(labels[index] || `#${index + 1}`)}</span>
                <div class="hero-info" style="display: flex; align-items: center; gap: 10px;">
                    ${heroImage ? `<img src="${escapeHtml(heroImage)}" alt="${escapeHtml(rec.heroName)}" style="width: 40px; height: 40px; object-fit: cover; border: 1px solid var(--border-color); border-radius: 4px;">` : ''}
                    <div>
                        <div class="hero-name">${escapeHtml(rec.heroName)}</div>
                        <div class="hero-detail">${escapeHtml(detail)}</div>
                    </div>
                </div>
                <span class="score">${Math.round(rec.score)}</span>
                ${badgeClass ? `<span class="badge ${badgeClass}">${badgeClass.toUpperCase()}</span>` : ''}
            </div>
        `;
    });

    dom.recList.innerHTML = html;

    if (recs.length > 0) {
        const best = recs[0];
        if (best.explanation && best.explanation.summary) {
            dom.explanationContent.innerHTML = `
                <strong>${escapeHtml(best.heroName)}</strong> — ${escapeHtml(best.explanation.summary)}
                ${best.explanation.details && best.explanation.details.length > 0 ? `
                    <ul style="margin-top: 6px; font-size: 0.75rem; color: var(--text-secondary); list-style: none; padding: 0;">
                        ${best.explanation.details.slice(0, 3).map(d => `
                            <li style="padding: 2px 0;">
                                <span style="color: var(--text-muted);">${escapeHtml(d.factor)}:</span>
                                ${escapeHtml(d.description)}
                            </li>
                        `).join('')}
                    </ul>
                ` : ''}
                ${best.confidence ? `<span style="color: var(--text-muted); font-size: 0.7rem;">Confidence: ${best.confidence}</span>` : ''}
            `;
        } else {
            dom.explanationContent.innerHTML = `
                <strong>${escapeHtml(best.heroName)}</strong> — ${escapeHtml(best.reason || 'Lựa chọn tối ưu.')}
                ${best.confidence ? `<br><span style="color: var(--text-muted); font-size: 0.7rem;">Confidence: ${best.confidence}</span>` : ''}
            `;
        }
    }
}

// ============================================================
// updateDraftScores
// ============================================================

function updateDraftScores() {
    const state = getDraftState();
    const bluePicks = state.getTeamPicks('blue');
    const redPicks = state.getTeamPicks('red');
    const patch = state.getCurrentPatch();

    const blueScore = calculateDraftScore(bluePicks, state.mode, patch, redPicks);
    const redScore = calculateDraftScore(redPicks, state.mode, patch, bluePicks);

    dom.yourScore.textContent = bluePicks.length > 0 ? `${blueScore}/100` : '--';
    dom.enemyScore.textContent = redPicks.length > 0 ? `${redScore}/100` : '--';

    if (bluePicks.length > 0 && redPicks.length > 0) {
        const advantage = blueScore - redScore;
        const sign = advantage > 0 ? '+' : '';
        dom.advantageScore.textContent = `${sign}${advantage}`;
        dom.advantageScore.style.color = advantage > 0 ? 'var(--green-color)' :
            advantage < 0 ? 'var(--red-color)' : 'var(--text-secondary)';
    } else {
        dom.advantageScore.textContent = '--';
    }
}

// ============================================================
// updateHeroPool — CÓ HÌNH ẢNH VUÔNG
// ============================================================

function updateHeroPool() {
    const state = getDraftState();

    let html = '';
    HEROES.forEach(hero => {
        const isAvailable = state.isHeroAvailable(hero.id);
        const selected = state.getAllSelectedHeroes();

        let cls = 'pool-tag';
        if (selected.includes(hero.id)) {
            const isBan = state.banSlots.some(s => s.heroId === hero.id);
            cls += isBan ? ' banned' : ' picked';
        } else if (isAvailable) {
            cls += ' available';
        }

        const isSelected = selectedHeroId === hero.id && isAvailable;

        html += `
            <span class="${cls}${isSelected ? ' selected' : ''}" 
                  title="${escapeHtml(hero.roles.join('/'))}" 
                  style="display: inline-flex; align-items: center; gap: 4px; ${isSelected ? 'border-color: var(--gold-color); background: rgba(245, 158, 11, 0.15);' : ''}"
                  data-hero-id="${hero.id}">
                ${hero.image ? `<img src="${escapeHtml(hero.image)}" alt="" style="width: 24px; height: 24px; object-fit: cover; border-radius: 4px;">` : ''}
                ${escapeHtml(hero.name)}
            </span>
        `;
    });

    dom.poolGrid.innerHTML = html || '<span style="color: var(--text-muted); font-size: 0.7rem;">No heroes</span>';
}

// ============================================================
// updateConfidence
// ============================================================

function updateConfidence() {
    const state = getDraftState();
    const totalPicks = state.pickSlots.filter(s => s.heroId !== null).length;

    if (totalPicks === 0) {
        dom.confidenceBadge.textContent = 'DATA CONFIDENCE: --';
        return;
    }

    let level = 'LOW';
    if (totalPicks >= 8) level = 'HIGH';
    else if (totalPicks >= 5) level = 'MEDIUM';

    dom.confidenceBadge.textContent = `DATA CONFIDENCE: ${level}`;
}

// ============================================================
// showFinalAnalysis — CÓ HÌNH ẢNH VUÔNG
// ============================================================

function showFinalAnalysis() {
    const state = getDraftState();
    const bluePicks = state.getTeamPicks('blue');
    const redPicks = state.getTeamPicks('red');
    const patch = state.getCurrentPatch();

    const blueScore = calculateDraftScore(bluePicks, state.mode, patch, redPicks);
    const redScore = calculateDraftScore(redPicks, state.mode, patch, bluePicks);

    const blueComp = analyzeTeamComposition(bluePicks);
    const redComp = analyzeTeamComposition(redPicks);

    const renderHeroWithImage = (id) => {
        const h = getHeroById(id);
        if (!h) return '?';
        return `
            <span style="display: inline-flex; align-items: center; gap: 4px;">
                ${h.image ? `<img src="${escapeHtml(h.image)}" alt="" style="width: 32px; height: 32px; object-fit: cover; border: 1px solid var(--border-color); border-radius: 4px;">` : ''}
                ${escapeHtml(h.name)}
            </span>
        `;
    };

    let html = `
        <div style="padding: 12px; background: var(--bg-primary); border-radius: var(--radius);">
            <h4 style="color: var(--gold-color); margin-bottom: 10px;">🏆 FINAL DRAFT ANALYSIS</h4>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px;">
                <div>
                    <strong style="color: var(--blue-color);">BLUE TEAM</strong>
                    <div style="font-size: 0.8rem; color: var(--text-secondary);">
                        ${bluePicks.map(id => renderHeroWithImage(id)).join(' → ')}
                        <br>Score: <strong style="color: var(--gold-color);">${blueScore}/100</strong>
                    </div>
                </div>
                <div>
                    <strong style="color: var(--red-color);">RED TEAM</strong>
                    <div style="font-size: 0.8rem; color: var(--text-secondary);">
                        ${redPicks.map(id => renderHeroWithImage(id)).join(' → ')}
                        <br>Score: <strong style="color: var(--gold-color);">${redScore}/100</strong>
                    </div>
                </div>
            </div>

            <div style="font-size: 0.8rem; color: var(--text-secondary);">
                <strong>Draft Advantage:</strong>
                <span style="color: ${blueScore > redScore ? 'var(--green-color)' : 'var(--red-color)'};">
                    ${blueScore > redScore ? '+' : ''}${blueScore - redScore}
                </span>
            </div>

            <hr style="border-color: var(--border-color); margin: 8px 0;">

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 0.75rem;">
                <div>
                    <strong style="color: var(--blue-color);">BLUE</strong>
                    <ul style="color: var(--text-secondary); list-style: none; padding: 0;">
                        ${blueComp.strengths.map(s => `<li>✓ ${escapeHtml(s)}</li>`).join('') || '<li>Chưa có dữ liệu</li>'}
                        ${blueComp.missing.map(s => `<li style="color: var(--red-color);">✗ ${escapeHtml(s)}</li>`).join('')}
                    </ul>
                </div>
                <div>
                    <strong style="color: var(--red-color);">RED</strong>
                    <ul style="color: var(--text-secondary); list-style: none; padding: 0;">
                        ${redComp.strengths.map(s => `<li>✓ ${escapeHtml(s)}</li>`).join('') || '<li>Chưa có dữ liệu</li>'}
                        ${redComp.missing.map(s => `<li style="color: var(--red-color);">✗ ${escapeHtml(s)}</li>`).join('')}
                    </ul>
                </div>
            </div>

            <div style="margin-top: 8px; font-size: 0.75rem; color: var(--text-secondary);">
                <strong>Win Condition:</strong> ${escapeHtml(blueComp.winCondition || 'Teamfight')}
            </div>
        </div>
    `;

    dom.recList.innerHTML = html;
    dom.explanationContent.innerHTML = 'Draft hoàn thành! Xem phân tích chi tiết bên trên.';
}

// ============================================================
// START
// ============================================================

document.addEventListener('DOMContentLoaded', initApp);

window.__app = {
    HEROES,
    getDraftState,
    initDraft,
    getRecommendations,
    calculateDraftScore,
    analyzeTeamComposition,
    whatIfAnalysis,
};