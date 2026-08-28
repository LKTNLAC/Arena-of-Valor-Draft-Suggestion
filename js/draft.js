// ============================================================
// draft.js — Draft State Management
// ============================================================

// ============================================================
// RANK_ACTIONS — Xen kẽ đúng thứ tự Ban/Pick
// ============================================================

export const RANK_ACTIONS = [
    // PHASE 1 — BAN (xen kẽ)
    { phase: 'ban_1', team: 'blue', actionType: 'ban', slot: 1 },
    { phase: 'ban_1', team: 'red', actionType: 'ban', slot: 1 },
    { phase: 'ban_1', team: 'blue', actionType: 'ban', slot: 2 },
    { phase: 'ban_1', team: 'red', actionType: 'ban', slot: 2 },
    { phase: 'ban_1', team: 'blue', actionType: 'ban', slot: 3 },
    { phase: 'ban_1', team: 'red', actionType: 'ban', slot: 3 },
    { phase: 'ban_1', team: 'blue', actionType: 'ban', slot: 4 },
    { phase: 'ban_1', team: 'red', actionType: 'ban', slot: 4 },
    { phase: 'ban_1', team: 'blue', actionType: 'ban', slot: 5 },
    { phase: 'ban_1', team: 'red', actionType: 'ban', slot: 5 },

    // PHASE 2 — PICK
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 1 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 1 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 2 },
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 2 },
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 3 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 3 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 4 },
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 4 },
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 5 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 5 },
];

// ============================================================
// GLOBAL_ACTIONS — 18 actions
// ============================================================

export const GLOBAL_ACTIONS = [
    // PHASE 1 — BAN
    { phase: 'ban_1', team: 'blue', actionType: 'ban', slot: 1 },
    { phase: 'ban_1', team: 'red', actionType: 'ban', slot: 1 },
    { phase: 'ban_1', team: 'blue', actionType: 'ban', slot: 2 },
    { phase: 'ban_1', team: 'red', actionType: 'ban', slot: 2 },

    // PHASE 1 — PICK
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 1 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 1 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 2 },
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 2 },
    { phase: 'pick_1', team: 'blue', actionType: 'pick', slot: 3 },
    { phase: 'pick_1', team: 'red', actionType: 'pick', slot: 3 },

    // PHASE 2 — BAN (bắt đầu bằng RED)
    { phase: 'ban_2', team: 'red', actionType: 'ban', slot: 3 },
    { phase: 'ban_2', team: 'blue', actionType: 'ban', slot: 3 },
    { phase: 'ban_2', team: 'red', actionType: 'ban', slot: 4 },
    { phase: 'ban_2', team: 'blue', actionType: 'ban', slot: 4 },

    // PHASE 2 — PICK
    { phase: 'pick_2', team: 'red', actionType: 'pick', slot: 4 },
    { phase: 'pick_2', team: 'blue', actionType: 'pick', slot: 4 },
    { phase: 'pick_2', team: 'blue', actionType: 'pick', slot: 5 },
    { phase: 'pick_2', team: 'red', actionType: 'pick', slot: 5 },
];

// ============================================================
// DRAFT STATE CLASS
// ============================================================

export class DraftState {
    constructor() {
        this.mode = 'rank';
        this.seriesFormat = null;
        this.currentGame = 1;
        this.maxGames = null;
        this.side = 'blue';
        this.patch = 'latest';
        this.currentActionIndex = 0;
        this.phase = 'ban_1';
        this.actions = [...RANK_ACTIONS];
        this.banSlots = [];
        this.pickSlots = [];
        this.teamBlue = { players: [], comfortHeroes: [], pickedHeroes: [], bannedHeroes: [] };
        this.teamRed = { players: [], comfortHeroes: [], pickedHeroes: [], bannedHeroes: [] };
        this.previousGames = [];
        this.currentGameData = null;
        this.isComplete = false;
        this.isSeriesComplete = false;
        this.history = [];
        this.allHeroIds = [];
        this.availableHeroes = [];
    }

    init(mode, side = 'blue', seriesFormat = null, allHeroIds = [], patch = 'latest') {
        this.mode = mode;
        this.side = side;
        this.seriesFormat = seriesFormat;
        this.patch = patch;
        this.allHeroIds = allHeroIds;
        this.currentGame = 1;
        this.maxGames = this.getMaxGamesFromFormat(seriesFormat);
        this.currentActionIndex = 0;
        this.phase = 'ban_1';
        this.banSlots = [];
        this.pickSlots = [];
        this.teamBlue = { players: [], comfortHeroes: [], pickedHeroes: [], bannedHeroes: [] };
        this.teamRed = { players: [], comfortHeroes: [], pickedHeroes: [], bannedHeroes: [] };
        this.previousGames = [];
        this.currentGameData = null;
        this.isComplete = false;
        this.isSeriesComplete = false;
        this.history = [];

        this.actions = mode === 'global' ? [...GLOBAL_ACTIONS] : [...RANK_ACTIONS];

        this.updatePhaseAndTurn();
        this.computeAvailableHeroes();
    }

    getMaxGamesFromFormat(format) {
        if (format === 'BO3') return 3;
        if (format === 'BO5') return 5;
        return null;
    }

    setPatch(patch) {
        this.patch = patch;
    }

    getCurrentPatch() {
        return this.patch;
    }

    updatePhaseAndTurn() {
        if (this.currentActionIndex < this.actions.length) {
            this.phase = this.actions[this.currentActionIndex].phase;
        } else {
            this.phase = 'complete';
            this.isComplete = true;
        }
    }

    getCurrentAction() {
        if (this.currentActionIndex < this.actions.length) {
            return this.actions[this.currentActionIndex];
        }
        return null;
    }

    getCurrentTeam() {
        const action = this.getCurrentAction();
        return action ? action.team : null;
    }

    getCurrentActionType() {
        const action = this.getCurrentAction();
        return action ? action.actionType : null;
    }

    getCurrentSlot() {
        const action = this.getCurrentAction();
        return action ? action.slot : null;
    }

    // ============================================================
    // performAction — ĐÃ SỬA CHO FULL CONTROL
    // ============================================================
    performAction(heroId, actorTeam = null) {
        const action = this.getCurrentAction();
        if (!action) return false;

        // QUAN TRỌNG: Luôn dùng team từ action, không dùng actorTeam
        // actorTeam chỉ để log và kiểm tra quyền, nhưng FULL CONTROL cho phép
        const team = action.team;
        const actionType = action.actionType;
        const slot = action.slot;

        // Nếu có actorTeam và khác team, chỉ log warning (không return false)
        if (actorTeam && actorTeam !== team) {
            console.warn(`[DraftState] 🎮 FULL CONTROL: ${actorTeam} acting for ${team}`);
        }

        // Skip ban (chỉ Rank mode)
        if (actionType === 'ban' && heroId === null) {
            if (this.mode === 'rank') {
                this.recordHistory(action, null, actorTeam);
                this.banSlots.push({ team, slot, heroId: null });
                this.advanceTurn();
                return true;
            }
            return false;
        }

        if (!heroId) return false;
        if (!this.isHeroAvailable(heroId)) return false;

        this.recordHistory(action, heroId, actorTeam);

        if (actionType === 'ban') {
            this.banSlots.push({ team, slot, heroId });
            const td = team === 'blue' ? this.teamBlue : this.teamRed;
            td.bannedHeroes.push(heroId);
        } else {
            this.pickSlots.push({ team, slot, heroId });
            const td = team === 'blue' ? this.teamBlue : this.teamRed;
            td.pickedHeroes.push(heroId);
        }

        this.advanceTurn();
        return true;
    }

    advanceTurn() {
        this.currentActionIndex++;
        this.updatePhaseAndTurn();
        this.computeAvailableHeroes();

        if (this.isDraftComplete()) {
            this.isComplete = true;
            this.saveGameToHistory();

            if (this.mode === 'global' && this.maxGames !== null) {
                if (this.currentGame >= this.maxGames) {
                    this.isSeriesComplete = true;
                }
            }
        }
    }

    recordHistory(action, heroId, actorTeam) {
        this.history.push({
            action: { ...action },
            heroId: heroId,
            actorTeam: actorTeam,
            banSlots: this.banSlots.map(s => ({ ...s })),
            pickSlots: this.pickSlots.map(s => ({ ...s })),
            actionIndex: this.currentActionIndex,
            currentGame: this.currentGame,
            previousGames: this.previousGames.map(g => JSON.parse(JSON.stringify(g))),
            currentGameData: this.currentGameData ? JSON.parse(JSON.stringify(this.currentGameData)) : null,
            teamBlue: {
                pickedHeroes: [...this.teamBlue.pickedHeroes],
                bannedHeroes: [...this.teamBlue.bannedHeroes],
            },
            teamRed: {
                pickedHeroes: [...this.teamRed.pickedHeroes],
                bannedHeroes: [...this.teamRed.bannedHeroes],
            },
            isComplete: this.isComplete,
            isSeriesComplete: this.isSeriesComplete,
        });
    }

    undo() {
        if (this.history.length === 0) return false;

        const prev = this.history.pop();

        this.currentActionIndex = prev.actionIndex;
        this.currentGame = prev.currentGame;
        this.banSlots = prev.banSlots.map(s => ({ ...s }));
        this.pickSlots = prev.pickSlots.map(s => ({ ...s }));
        this.previousGames = prev.previousGames.map(g => JSON.parse(JSON.stringify(g)));
        this.currentGameData = prev.currentGameData ? JSON.parse(JSON.stringify(prev.currentGameData)) : null;
        this.teamBlue.pickedHeroes = [...prev.teamBlue.pickedHeroes];
        this.teamBlue.bannedHeroes = [...prev.teamBlue.bannedHeroes];
        this.teamRed.pickedHeroes = [...prev.teamRed.pickedHeroes];
        this.teamRed.bannedHeroes = [...prev.teamRed.bannedHeroes];
        this.isComplete = prev.isComplete;
        this.isSeriesComplete = prev.isSeriesComplete;

        this.updatePhaseAndTurn();
        this.computeAvailableHeroes();
        return true;
    }

    reset() {
        this.currentActionIndex = 0;
        this.banSlots = [];
        this.pickSlots = [];
        this.teamBlue.pickedHeroes = [];
        this.teamBlue.bannedHeroes = [];
        this.teamRed.pickedHeroes = [];
        this.teamRed.bannedHeroes = [];
        this.history = [];
        this.isComplete = false;
        this.isSeriesComplete = false;
        this.currentGame = 1;
        this.previousGames = [];
        this.currentGameData = null;
        this.updatePhaseAndTurn();
        this.computeAvailableHeroes();
    }

    saveGameToHistory() {
        if (this.mode !== 'global') return;

        const gameData = {
            game: this.currentGame,
            bans: {
                blue: this.getTeamBans('blue'),
                red: this.getTeamBans('red'),
            },
            picks: {
                blue: this.getTeamPicks('blue'),
                red: this.getTeamPicks('red'),
            },
            banSlots: this.banSlots.map(s => ({ ...s })),
            pickSlots: this.pickSlots.map(s => ({ ...s })),
        };

        this.previousGames.push(gameData);
        this.currentGameData = gameData;
    }

    startNewGame() {
        if (this.mode !== 'global') return false;
        if (this.isSeriesComplete) return false;
        if (this.maxGames !== null && this.currentGame >= this.maxGames) {
            this.isSeriesComplete = true;
            return false;
        }
        if (!this.isComplete) {
            console.warn('[DraftState] Cannot start new game: current game not complete');
            return false;
        }

        this.currentGame++;
        this.currentActionIndex = 0;
        this.banSlots = [];
        this.pickSlots = [];
        this.teamBlue.pickedHeroes = [];
        this.teamBlue.bannedHeroes = [];
        this.teamRed.pickedHeroes = [];
        this.teamRed.bannedHeroes = [];
        this.history = [];
        this.isComplete = false;
        this.updatePhaseAndTurn();
        this.computeAvailableHeroes();
        return true;
    }

    getAllSeriesPicks() {
        const allPicks = new Set();
        this.pickSlots.forEach(s => { if (s.heroId) allPicks.add(s.heroId); });
        for (const game of this.previousGames) {
            if (game.picks) {
                if (game.picks.blue) game.picks.blue.forEach(id => allPicks.add(id));
                if (game.picks.red) game.picks.red.forEach(id => allPicks.add(id));
            }
            if (game.pickSlots) {
                game.pickSlots.forEach(s => { if (s.heroId) allPicks.add(s.heroId); });
            }
        }
        return Array.from(allPicks);
    }

    getAllSeriesBans() {
        const allBans = new Set();
        this.banSlots.forEach(s => { if (s.heroId) allBans.add(s.heroId); });
        for (const game of this.previousGames) {
            if (game.bans) {
                if (game.bans.blue) game.bans.blue.forEach(id => allBans.add(id));
                if (game.bans.red) game.bans.red.forEach(id => allBans.add(id));
            }
            if (game.banSlots) {
                game.banSlots.forEach(s => { if (s.heroId) allBans.add(s.heroId); });
            }
        }
        return Array.from(allBans);
    }

    isHeroAvailable(heroId) {
        if (!heroId) return false;

        if (this.banSlots.some(s => s.heroId === heroId)) return false;
        if (this.pickSlots.some(s => s.heroId === heroId)) return false;

        if (this.mode === 'global') {
            if (this.getAllSeriesPicks().includes(heroId)) return false;
        }

        return true;
    }

    computeAvailableHeroes() {
        if (!this.allHeroIds || this.allHeroIds.length === 0) {
            this.availableHeroes = [];
            return;
        }
        this.availableHeroes = this.allHeroIds.filter(id => this.isHeroAvailable(id));
    }

    setHeroPool(allHeroIds) {
        this.allHeroIds = allHeroIds;
        this.computeAvailableHeroes();
    }

    getTeamPicks(team) {
        return this.pickSlots.filter(s => s.team === team && s.heroId !== null).map(s => s.heroId);
    }

    getTeamBans(team) {
        return this.banSlots.filter(s => s.team === team && s.heroId !== null).map(s => s.heroId);
    }

    getAllSelectedHeroes() {
        const all = [];
        this.banSlots.forEach(s => { if (s.heroId) all.push(s.heroId); });
        this.pickSlots.forEach(s => { if (s.heroId) all.push(s.heroId); });
        return all;
    }

    isDraftComplete() {
        return this.currentActionIndex >= this.actions.length;
    }

    canStartNewGame() {
        if (this.mode !== 'global') return false;
        if (this.isSeriesComplete) return false;
        if (this.maxGames !== null && this.currentGame >= this.maxGames) return false;
        if (!this.isComplete) return false;
        return true;
    }

    getStatusText() {
        if (this.isSeriesComplete) return 'SERIES COMPLETE';
        if (this.isComplete) return 'GAME COMPLETE';
        const action = this.getCurrentAction();
        if (!action) return 'DRAFT COMPLETE';
        const teamLabel = action.team === 'blue' ? 'BLUE' : 'RED';
        const actionLabel = action.actionType === 'ban' ? 'BAN' : 'PICK';
        const phaseLabel = action.phase === 'ban_1' ? 'PHASE 1 BAN' :
            action.phase === 'pick_1' ? 'PHASE 1 PICK' :
            action.phase === 'ban_2' ? 'PHASE 2 BAN' : 'PHASE 2 PICK';
        return `${phaseLabel} — ${teamLabel} ${actionLabel} ${action.slot}`;
    }

    getDraftData() {
        return {
            bluePicks: this.getTeamPicks('blue'),
            redPicks: this.getTeamPicks('red'),
            blueBans: this.getTeamBans('blue'),
            redBans: this.getTeamBans('red'),
            mode: this.mode,
            game: this.currentGame,
            side: this.side,
            patch: this.patch,
            previousGames: this.previousGames,
            seriesFormat: this.seriesFormat,
            isSeriesComplete: this.isSeriesComplete,
        };
    }
}

// ============================================================
// SINGLETON
// ============================================================

let draftStateInstance = null;

export function createDraftState() {
    draftStateInstance = new DraftState();
    return draftStateInstance;
}

export function getDraftState() {
    if (!draftStateInstance) {
        draftStateInstance = new DraftState();
    }
    return draftStateInstance;
}

export function initDraft(mode, side = 'blue', seriesFormat = null, allHeroIds = [], patch = 'latest') {
    draftStateInstance = new DraftState();
    draftStateInstance.init(mode, side, seriesFormat, allHeroIds, patch);
    return draftStateInstance;
}

export function resetDraftState() {
    if (draftStateInstance) {
        draftStateInstance.reset();
    }
    return draftStateInstance;
}