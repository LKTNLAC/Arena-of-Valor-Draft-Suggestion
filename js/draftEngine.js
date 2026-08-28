// ============================================================
// draftEngine.js — Core Draft Engine
// ============================================================

import { getHeroById, HEROES } from './heroData.js';
import {
    getRankStats,
    getTournamentStats,
    getManualStats,
    getCounters,
    getSynergies,
    getHeroStats,
    getCounterScore,
    getSynergyScore,
    getConfidenceLevel,
} from './dataLoader.js';
import { getDraftState } from './draft.js';

// ============================================================
// CONSTANTS
// ============================================================

const ROLE_ORDER = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];

// ============================================================
// HELPERS
// ============================================================

function normalize(value, min = 0, max = 100) {
    return Math.min(max, Math.max(min, value));
}

function getStatsForHero(heroId, mode, patch) {
    let stats = [];
    if (mode === 'global') {
        stats = getTournamentStats().filter(s => s.heroId === heroId);
        if (stats.length === 0) {
            stats = getRankStats().filter(s => s.heroId === heroId);
        }
    } else {
        stats = getRankStats().filter(s => s.heroId === heroId);
        if (stats.length === 0) {
            stats = getTournamentStats().filter(s => s.heroId === heroId);
        }
    }

    if (patch && patch !== 'latest' && patch !== 'all') {
        stats = stats.filter(s => s.patch === patch);
    } else if (patch === 'latest' || patch === 'all') {
        const patches = [...new Set(stats.map(s => s.patch).filter(p => p && p !== 'unknown'))];
        if (patches.length > 0) {
            const latest = patches.sort().reverse()[0];
            stats = stats.filter(s => s.patch === latest);
        }
    }

    return stats;
}

// ============================================================
// SCORING FUNCTIONS
// ============================================================

function calculateMetaScore(heroId, mode, patch) {
    const stats = getStatsForHero(heroId, mode, patch);
    const manualStats = getManualStats().filter(s => s.heroId === heroId);

    if (stats.length === 0 && manualStats.length === 0) return 50;

    let score = 0;
    let weightSum = 0;

    if (stats.length > 0) {
        const avg = stats.reduce((acc, s) => {
            const win = s.winRate || 0;
            const pick = s.pickRate || 0;
            const ban = s.banRate || 0;
            const sampleWeight = Math.min((s.sampleSize || 0) / 500, 1);
            const baseScore = (win * 0.5 + pick * 0.3 + ban * 0.2);
            return acc + baseScore * sampleWeight;
        }, 0);
        const base = avg / stats.length;
        score += base * 0.7;
        weightSum += 0.7;
    }

    if (manualStats.length > 0) {
        const avg = manualStats.reduce((acc, s) => {
            const win = s.winRate || 0;
            const pick = s.pickRate || 0;
            const ban = s.banRate || 0;
            const priority = s.priority || 0.5;
            return acc + (win * 0.3 + pick * 0.2 + ban * 0.2 + priority * 0.3);
        }, 0);
        const base = avg / manualStats.length;
        score += base * 0.3;
        weightSum += 0.3;
    }

    if (weightSum === 0) return 50;
    return normalize((score / weightSum) * 100);
}

function calculateDraftFit(heroId, teamPicks) {
    const hero = getHeroById(heroId);
    if (!hero) return 50;

    let score = 50;
    let factors = 0;

    const currentRoles = [];
    teamPicks.forEach(id => {
        const h = getHeroById(id);
        if (h) {
            h.roles.forEach(r => currentRoles.push(r));
        }
    });

    const missingRoles = ROLE_ORDER.filter(r => !currentRoles.includes(r));

    if (missingRoles.length > 0) {
        const canFill = hero.roles.some(r => missingRoles.includes(r));
        if (canFill) {
            score += 25 * (1 + (missingRoles.length - 1) * 0.1);
            factors++;
        }
    }

    if (hero.roles.length >= 2 && teamPicks.length < 3) {
        score += 15;
        factors++;
    }

    const roleCount = {};
    teamPicks.forEach(id => {
        const h = getHeroById(id);
        if (h) {
            h.roles.forEach(r => {
                roleCount[r] = (roleCount[r] || 0) + 1;
            });
        }
    });
    for (const role of hero.roles) {
        if (roleCount[role] && roleCount[role] >= 2) {
            score -= 15;
            factors++;
        }
    }

    return normalize(score + (factors > 0 ? factors * 2 : 0));
}

function calculateCounterScore(heroId, enemyPicks) {
    if (!enemyPicks || enemyPicks.length === 0) return 50;

    let totalScore = 0;
    let count = 0;

    for (const enemyId of enemyPicks) {
        const cs = getCounterScore(heroId, enemyId);
        totalScore += cs;
        count++;
    }

    if (count === 0) return 50;
    const avg = totalScore / count;
    return normalize(avg * 10);
}

function calculateSynergyScore(heroId, teamPicks) {
    if (!teamPicks || teamPicks.length === 0) return 50;

    let totalScore = 0;
    let count = 0;

    for (const teammateId of teamPicks) {
        const synergy = getSynergyScore(heroId, teammateId);
        totalScore += synergy;
        count++;
    }

    if (count === 0) return 50;
    const avg = totalScore / count;
    return normalize(avg * 10);
}

function calculateComfortScore(heroId, playerPool) {
    if (!playerPool || playerPool.length === 0) return 50;

    let bestScore = 0;
    for (const player of playerPool) {
        if (Array.isArray(player)) {
            if (player.includes(heroId)) {
                const index = player.indexOf(heroId);
                const comfort = Math.max(50, 80 - (index * 5));
                bestScore = Math.max(bestScore, comfort);
            }
        } else if (player.heroId === heroId) {
            bestScore = Math.max(bestScore, player.comfort || 75);
        }
    }

    return bestScore > 0 ? normalize(bestScore) : 50;
}

function calculateFlexScore(heroId, teamPicks) {
    const hero = getHeroById(heroId);
    if (!hero) return 0;

    const roleCount = hero.roles.length;
    let flexBonus = (roleCount - 1) * 50;

    if (teamPicks.length >= 4) {
        flexBonus *= 0.5;
    }

    return normalize(flexBonus);
}

function calculateRiskScore(heroId, mode, patch) {
    const hero = getHeroById(heroId);
    if (!hero) return 0;

    let risk = 0;
    risk += (hero.difficulty - 1) * 10;

    const stats = getStatsForHero(heroId, mode, patch);
    const totalSample = stats.reduce((sum, s) => sum + (s.sampleSize || 0), 0);

    if (totalSample < 10) risk += 30;
    else if (totalSample < 50) risk += 20;
    else if (totalSample < 100) risk += 10;
    else if (totalSample < 300) risk += 5;

    return normalize(risk);
}

function calculateConfidence(heroId, mode, patch) {
    const stats = getStatsForHero(heroId, mode, patch);
    const totalSample = stats.reduce((sum, s) => sum + (s.sampleSize || 0), 0);
    return getConfidenceLevel(totalSample);
}

// ============================================================
// MAIN SCORING
// ============================================================

export function scoreHero(heroId, context) {
    const {
        mode,
        patch,
        teamPicks,
        teamBans,
        enemyPicks,
        enemyBans,
        playerPool,
        currentActionType,
        team,
    } = context;

    const hero = getHeroById(heroId);
    if (!hero) return null;

    const allSelected = [...teamPicks, ...teamBans, ...enemyPicks, ...enemyBans].filter(Boolean);
    if (allSelected.includes(heroId)) return null;

    const metaScore = calculateMetaScore(heroId, mode, patch);
    const draftFit = calculateDraftFit(heroId, teamPicks);
    const counterScore = calculateCounterScore(heroId, enemyPicks);
    const synergyScore = calculateSynergyScore(heroId, teamPicks);
    const comfortScore = calculateComfortScore(heroId, playerPool);
    const flexScore = calculateFlexScore(heroId, teamPicks);
    const riskScore = calculateRiskScore(heroId, mode, patch);

    let wMeta = 0.25, wDraft = 0.20, wCounter = 0.20, wSynergy = 0.15, wComfort = 0.10, wFlex = 0.10;
    let riskPenalty = 0.20;

    if (mode === 'global') {
        wMeta = 0.30; wDraft = 0.15; wCounter = 0.20; wSynergy = 0.15; wComfort = 0.05; wFlex = 0.15;
        riskPenalty = 0.15;
    }

    if (currentActionType === 'ban') {
        wMeta = 0.35; wDraft = 0.05; wCounter = 0.35; wSynergy = 0.05; wComfort = 0.05; wFlex = 0.05;
        riskPenalty = 0.10;
    }

    const totalWeight = wMeta + wDraft + wCounter + wSynergy + wComfort + wFlex;

    const positive =
        metaScore * (wMeta / totalWeight) +
        draftFit * (wDraft / totalWeight) +
        counterScore * (wCounter / totalWeight) +
        synergyScore * (wSynergy / totalWeight) +
        comfortScore * (wComfort / totalWeight) +
        flexScore * (wFlex / totalWeight);

    const finalScore = normalize(positive - (riskScore / 100) * riskPenalty * 100);

    const explanation = generateDetailedExplanation(heroId, context, {
        metaScore,
        draftFit,
        counterScore,
        synergyScore,
        comfortScore,
        flexScore,
        riskScore,
        finalScore,
    });

    return {
        heroId,
        heroName: hero.name,
        roles: hero.roles,
        difficulty: hero.difficulty,
        tags: hero.tags,
        metaScore: Math.round(metaScore),
        draftFit: Math.round(draftFit),
        counterScore: Math.round(counterScore),
        synergyScore: Math.round(synergyScore),
        comfortScore: Math.round(comfortScore),
        flexScore: Math.round(flexScore),
        riskScore: Math.round(riskScore),
        totalScore: finalScore,
        confidence: calculateConfidence(heroId, mode, patch),
        reason: generateReason(heroId, context, {
            metaScore,
            draftFit,
            counterScore,
            synergyScore,
            comfortScore,
            flexScore,
            riskScore,
        }),
        explanation,
    };
}

// ============================================================
// EXPLANATION
// ============================================================

function generateDetailedExplanation(heroId, context, scores) {
    const hero = getHeroById(heroId);
    if (!hero) return { summary: 'Không có dữ liệu.', details: [] };

    const { enemyPicks, teamPicks, mode, currentActionType } = context;
    const details = [];

    if (scores.metaScore > 70) {
        details.push({
            factor: 'Meta Strength',
            score: Math.round(scores.metaScore),
            description: `Hero mạnh trong meta hiện tại (${Math.round(scores.metaScore)}/100)`,
        });
    }

    if (scores.counterScore > 70 && enemyPicks && enemyPicks.length > 0) {
        const strongCounters = enemyPicks.filter(eid => getCounterScore(heroId, eid) >= 6);
        if (strongCounters.length > 0) {
            const names = strongCounters.map(id => getHeroById(id)?.name || id).join(', ');
            details.push({
                factor: 'Counter',
                score: Math.round(scores.counterScore),
                description: `Counter mạnh với ${strongCounters.length} hero đối phương: ${names}`,
            });
        } else {
            details.push({
                factor: 'Counter',
                score: Math.round(scores.counterScore),
                description: `Counter tốt với đội hình đối phương (${Math.round(scores.counterScore)}/100)`,
            });
        }
    }

    if (scores.synergyScore > 70 && teamPicks && teamPicks.length > 0) {
        const strongSynergies = teamPicks.filter(tid => getSynergyScore(heroId, tid) >= 6);
        if (strongSynergies.length > 0) {
            const names = strongSynergies.map(id => getHeroById(id)?.name || id).join(', ');
            details.push({
                factor: 'Synergy',
                score: Math.round(scores.synergyScore),
                description: `Synergy tốt với ${strongSynergies.length} đồng đội: ${names}`,
            });
        } else {
            details.push({
                factor: 'Synergy',
                score: Math.round(scores.synergyScore),
                description: `Synergy tốt với đội hình (${Math.round(scores.synergyScore)}/100)`,
            });
        }
    }

    if (scores.draftFit > 70) {
        const currentRoles = [];
        teamPicks.forEach(id => {
            const h = getHeroById(id);
            if (h) h.roles.forEach(r => currentRoles.push(r));
        });
        const missingRoles = ROLE_ORDER.filter(r => !currentRoles.includes(r));
        if (missingRoles.length > 0) {
            details.push({
                factor: 'Role Fit',
                score: Math.round(scores.draftFit),
                description: `Phù hợp với vị trí còn thiếu: ${missingRoles.join(', ')}`,
            });
        } else {
            details.push({
                factor: 'Role Fit',
                score: Math.round(scores.draftFit),
                description: `Phù hợp với đội hình hiện tại (${Math.round(scores.draftFit)}/100)`,
            });
        }
    }

    if (scores.flexScore > 50) {
        details.push({
            factor: 'Flexibility',
            score: Math.round(scores.flexScore),
            description: `Có thể chơi nhiều vị trí: ${hero.roles.join('/')}`,
        });
    }

    if (scores.comfortScore > 70) {
        details.push({
            factor: 'Player Comfort',
            score: Math.round(scores.comfortScore),
            description: `Người chơi thành thạo hero này (${Math.round(scores.comfortScore)}/100)`,
        });
    }

    if (scores.riskScore > 50) {
        details.push({
            factor: 'Risk',
            score: Math.round(scores.riskScore),
            description: `Rủi ro cao (${Math.round(scores.riskScore)}/100) do độ khó cao hoặc mẫu dữ liệu nhỏ`,
        });
    }

    const summary = details.length > 0
        ? details.map(d => d.description).join('. ')
        : `Lựa chọn an toàn, phù hợp với đội hình hiện tại.`;

    return { summary, details };
}

function generateReason(heroId, context, scores) {
    const hero = getHeroById(heroId);
    if (!hero) return 'Không có dữ liệu.';

    const reasons = [];
    const { enemyPicks, teamPicks } = context;

    if (scores.metaScore > 70) reasons.push(`Meta mạnh (${Math.round(scores.metaScore)}/100)`);
    if (scores.counterScore > 70 && enemyPicks?.length > 0) {
        reasons.push(`Counter tốt với ${enemyPicks.length} hero đối phương`);
    }
    if (scores.synergyScore > 70 && teamPicks?.length > 0) {
        reasons.push(`Synergy tốt với đội hình`);
    }
    if (scores.draftFit > 70) reasons.push(`Phù hợp role còn thiếu`);
    if (scores.flexScore > 50) reasons.push(`Có thể flex ${hero.roles.join('/')}`);
    if (scores.comfortScore > 70) reasons.push(`Người chơi thành thạo`);

    if (reasons.length === 0) return `Lựa chọn an toàn, phù hợp với đội hình hiện tại.`;
    return reasons.join('; ');
}

// ============================================================
// RECOMMENDATION APIS
// ============================================================

export function getRecommendations(state, topN = 5) {
    const currentAction = state.getCurrentAction();
    if (!currentAction) return [];

    const team = currentAction.team;
    const actionType = currentAction.actionType;
    const mode = state.mode;
    const patch = state.getCurrentPatch();

    const available = state.availableHeroes || [];

    const teamPicks = state.getTeamPicks(team);
    const teamBans = state.getTeamBans(team);
    const enemyTeam = team === 'blue' ? 'red' : 'blue';
    const enemyPicks = state.getTeamPicks(enemyTeam);
    const enemyBans = state.getTeamBans(enemyTeam);

    const playerPool = team === 'blue' ? state.teamBlue.comfortHeroes : state.teamRed.comfortHeroes;

    const context = {
        mode,
        patch,
        teamPicks,
        teamBans,
        enemyPicks,
        enemyBans,
        playerPool,
        currentActionType: actionType,
        team,
    };

    const scored = [];
    for (const heroId of available) {
        const result = scoreHero(heroId, context);
        if (result) scored.push(result);
    }

    scored.sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        return a.heroName.localeCompare(b.heroName);
    });

    return scored.slice(0, topN);
}

export function getBanRecommendations(state, topN = 5) {
    const currentAction = state.getCurrentAction();
    if (!currentAction || currentAction.actionType !== 'ban') return [];

    const recs = getRecommendations(state, topN);
    return recs.map(r => ({
        heroId: r.heroId,
        heroName: r.heroName,
        score: r.totalScore,
        reason: r.reason,
        threat: r.counterScore > 70 ? 'HIGH' : r.counterScore > 50 ? 'MEDIUM' : 'LOW',
        confidence: r.confidence,
        metaScore: r.metaScore,
        counterScore: r.counterScore,
        explanation: r.explanation,
    }));
}

export function getPickRecommendations(state, topN = 5) {
    const currentAction = state.getCurrentAction();
    if (!currentAction || currentAction.actionType !== 'pick') return [];

    const recs = getRecommendations(state, topN);
    return recs.map(r => ({
        heroId: r.heroId,
        heroName: r.heroName,
        score: r.totalScore,
        role: r.roles[0] || 'Unknown',
        synergy: r.synergyScore,
        counter: r.counterScore,
        risk: r.riskScore,
        reason: r.reason,
        confidence: r.confidence,
        metaScore: r.metaScore,
        draftFit: r.draftFit,
        comfortScore: r.comfortScore,
        explanation: r.explanation,
    }));
}

// ============================================================
// DRAFT SCORE
// ============================================================

export function calculateDraftScore(teamPicks, mode, patch, enemyPicks = []) {
    if (!teamPicks || teamPicks.length === 0) return 0;

    let totalScore = 0;
    const roles = [];

    for (const heroId of teamPicks) {
        const hero = getHeroById(heroId);
        if (!hero) continue;

        const stats = getStatsForHero(heroId, mode, patch);
        const manualStats = getManualStats().filter(s => s.heroId === heroId);

        let winRate = 0, pickRate = 0, banRate = 0;
        if (stats.length > 0) {
            winRate = stats.reduce((sum, s) => sum + (s.winRate || 0), 0) / stats.length;
            pickRate = stats.reduce((sum, s) => sum + (s.pickRate || 0), 0) / stats.length;
            banRate = stats.reduce((sum, s) => sum + (s.banRate || 0), 0) / stats.length;
        } else if (manualStats.length > 0) {
            const m = manualStats[0];
            winRate = m.winRate || 0.5;
            pickRate = m.pickRate || 0.2;
            banRate = m.banRate || 0.1;
        }

        const metaScore = (winRate * 0.5 + pickRate * 0.3 + banRate * 0.2) * 100;
        const roleScore = ROLE_ORDER.includes(hero.roles[0]) ? 80 : 50;

        let counterTotal = 0, counterCount = 0;
        if (enemyPicks && enemyPicks.length > 0) {
            for (const enemyId of enemyPicks) {
                const cs = getCounterScore(heroId, enemyId);
                counterTotal += cs;
                counterCount++;
            }
        }
        const counterScore = counterCount > 0 ? (counterTotal / counterCount) * 10 : 50;

        let synergyTotal = 0, synergyCount = 0;
        for (const otherId of teamPicks) {
            if (otherId === heroId) continue;
            const ss = getSynergyScore(heroId, otherId);
            synergyTotal += ss;
            synergyCount++;
        }
        const synergyScore = synergyCount > 0 ? (synergyTotal / synergyCount) * 10 : 50;

        const heroScore = (metaScore * 0.3 + roleScore * 0.2 + counterScore * 0.3 + synergyScore * 0.2);
        totalScore += heroScore;
        roles.push(hero.roles[0]);
    }

    const uniqueRoles = new Set(roles);
    const roleBonus = Math.min(uniqueRoles.size / 5, 1) * 20;

    let balancePenalty = 0;
    const roleCount = {};
    roles.forEach(r => { roleCount[r] = (roleCount[r] || 0) + 1; });
    for (const count of Object.values(roleCount)) {
        if (count > 2) balancePenalty += (count - 2) * 5;
    }

    const avgScore = teamPicks.length > 0 ? totalScore / teamPicks.length : 0;
    return Math.round(normalize(avgScore + roleBonus - balancePenalty));
}

// ============================================================
// TEAM COMPOSITION ANALYSIS
// ============================================================

export function analyzeTeamComposition(teamPicks) {
    const roles = [];
    const tags = [];
    let hasTank = false, hasMobility = false, hasBurst = false, hasControl = false,
        hasSustain = false, hasMagic = false, hasPhysical = false, hasEngage = false;

    for (const heroId of teamPicks) {
        const hero = getHeroById(heroId);
        if (!hero) continue;

        roles.push(...hero.roles);
        tags.push(...hero.tags);

        if (hero.tags.includes('Tank')) hasTank = true;
        if (hero.tags.includes('Mobility')) hasMobility = true;
        if (hero.tags.includes('Burst')) hasBurst = true;
        if (hero.tags.includes('Crowd Control')) hasControl = true;
        if (hero.tags.includes('Sustain')) hasSustain = true;
        if (hero.tags.includes('Magic')) hasMagic = true;
        if (hero.tags.includes('Assassin') || hero.tags.includes('Fighter')) hasPhysical = true;
        if (hero.tags.includes('Engage')) hasEngage = true;
    }

    const missing = [];
    if (!hasTank) missing.push('Thiếu Tank/Frontline');
    if (!hasControl) missing.push('Thiếu Crowd Control');

    const strengths = [];
    if (hasBurst) strengths.push('Burst damage mạnh');
    if (hasControl) strengths.push('Crowd Control tốt');
    if (hasSustain) strengths.push('Sustain tốt');
    if (hasMobility) strengths.push('Cơ động cao');
    if (hasTank) strengths.push('Frontline vững chắc');

    const winConditions = [];
    if (hasMobility && hasBurst) winConditions.push({ name: 'Pick-off / Gank', score: 80 });
    if (hasSustain && hasTank) winConditions.push({ name: 'Teamfight / Objective', score: 85 });
    if (!hasTank && hasBurst) winConditions.push({ name: 'Burst / Early Game', score: 75 });
    if (hasControl && hasBurst) winConditions.push({ name: 'Crowd Control Combo', score: 70 });

    const bestWinCondition = winConditions.length > 0
        ? winConditions.sort((a, b) => b.score - a.score)[0].name
        : 'Teamfight';

    return {
        roles,
        tags,
        missing,
        strengths,
        hasTank,
        hasMobility,
        hasBurst,
        hasControl,
        hasSustain,
        hasMagic,
        hasPhysical,
        hasEngage,
        winCondition: bestWinCondition,
        winConditions,
    };
}

// ============================================================
// WHAT-IF SIMULATION
// ============================================================

export function whatIfAnalysis(state, actionType, heroId) {
    const hero = getHeroById(heroId);
    if (!hero) {
        return {
            heroId,
            exists: false,
            message: `Hero "${heroId}" không tồn tại.`,
        };
    }

    if (!state.isHeroAvailable(heroId)) {
        return {
            heroId,
            exists: true,
            name: hero.name,
            message: `${hero.name} không khả dụng (đã bị ban/pick).`,
            available: false,
        };
    }

    const currentRecs = getRecommendations(state, 5);
    const currentRank = currentRecs.findIndex(r => r.heroId === heroId) + 1;

    const stateCopy = JSON.parse(JSON.stringify(state));

    const action = stateCopy.actions ? stateCopy.actions[stateCopy.currentActionIndex] : null;
    if (action && action.actionType === actionType) {
        if (actionType === 'ban') {
            stateCopy.banSlots.push({ team: action.team, slot: action.slot, heroId });
        } else {
            stateCopy.pickSlots.push({ team: action.team, slot: action.slot, heroId });
        }
        stateCopy.currentActionIndex++;
    }

    const team = state.side;
    const enemyTeam = team === 'blue' ? 'red' : 'blue';
    const newPicks = stateCopy.pickSlots ? stateCopy.pickSlots.filter(s => s.team === team).map(s => s.heroId) : [];
    const newEnemyPicks = stateCopy.pickSlots ? stateCopy.pickSlots.filter(s => s.team === enemyTeam).map(s => s.heroId) : [];

    const newScore = calculateDraftScore(newPicks, state.mode, state.patch, newEnemyPicks);
    const currentScore = calculateDraftScore(
        state.getTeamPicks(team),
        state.mode,
        state.patch,
        state.getTeamPicks(enemyTeam)
    );

    return {
        heroId,
        exists: true,
        name: hero.name,
        currentRank: currentRank > 0 ? currentRank : null,
        score: currentRank > 0 ? currentRecs[currentRank - 1]?.totalScore : null,
        currentDraftScore: currentScore,
        newDraftScore: newScore,
        scoreChange: newScore - currentScore,
        message: currentRank > 0
            ? `${hero.name} — Rank #${currentRank}, Score: ${Math.round(currentRecs[currentRank - 1]?.totalScore || 0)}/100. Draft Score: ${currentScore} → ${newScore} (${newScore - currentScore > 0 ? '+' : ''}${newScore - currentScore})`
            : `${hero.name} — Không có trong top 5 recommendations.`,
        available: true,
        reason: currentRank > 0 ? currentRecs[currentRank - 1]?.reason : null,
        explanation: currentRank > 0 ? currentRecs[currentRank - 1]?.explanation : null,
    };
}