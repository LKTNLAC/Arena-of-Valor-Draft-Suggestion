// ============================================================
// dataLoader.js — Data Loading & Normalization
// ============================================================

import { HEROES, getHeroById } from './heroData.js';

// ============================================================
// DATA STATE
// ============================================================

let dataState = {
    rankStats: [],
    tournamentStats: [],
    manualStats: [],
    counters: [],
    synergies: [],
    isLoaded: false,
    errors: [],
};

// ============================================================
// DATA CONTRACT:
// winRate, pickRate, banRate: 0.0 – 1.0 (normalized)
// counter score: 0 – 10
// synergy score: 0 – 10
// sampleSize: integer >= 0
// ============================================================

// ============================================================
// LOAD FUNCTIONS
// ============================================================

export async function loadAllData() {
    try {
        const [rankRes, tourRes, manualRes, counterRes, synergyRes] = await Promise.all([
            fetch('data/rankStats.json').catch(() => null),
            fetch('data/tournamentStats.json').catch(() => null),
            fetch('data/manualStats.json').catch(() => null),
            fetch('data/counters.json').catch(() => null),
            fetch('data/synergies.json').catch(() => null),
        ]);

        dataState.rankStats = rankRes && rankRes.ok ? await rankRes.json() : [];
        dataState.tournamentStats = tourRes && tourRes.ok ? await tourRes.json() : [];
        dataState.manualStats = manualRes && manualRes.ok ? await manualRes.json() : [];
        dataState.counters = counterRes && counterRes.ok ? await counterRes.json() : [];
        dataState.synergies = synergyRes && synergyRes.ok ? await synergyRes.json() : [];

        dataState.rankStats = normalizeStats(dataState.rankStats, 'rank');
        dataState.tournamentStats = normalizeStats(dataState.tournamentStats, 'tournament');
        dataState.manualStats = normalizeStats(dataState.manualStats, 'manual');

        dataState.counters = validateCounters(dataState.counters);
        dataState.synergies = validateSynergies(dataState.synergies);

        dataState.isLoaded = true;
        dataState.errors = [];
        console.log('[DataLoader] All data loaded successfully.');
        return dataState;
    } catch (err) {
        console.error('[DataLoader] Error loading data:', err);
        dataState.errors.push('Không thể tải dữ liệu. Vui lòng kiểm tra file JSON.');
        dataState.isLoaded = false;
        return dataState;
    }
}

function normalizeStats(stats, source) {
    if (!Array.isArray(stats)) return [];

    return stats.map(stat => {
        const heroId = stat.heroId || stat.id || '';
        const hero = getHeroById(heroId);

        return {
            heroId,
            heroName: hero ? hero.name : stat.heroName || heroId,
            source: source,
            patch: stat.patch || 'unknown',
            sampleSize: stat.sampleSize || 0,
            winRate: normalizeValue(stat.winRate),
            pickRate: normalizeValue(stat.pickRate),
            banRate: normalizeValue(stat.banRate),
            tier: stat.tier || null,
            role: stat.role || null,
            priority: stat.priority !== undefined ? normalizeValue(stat.priority) : 0.5,
            ...stat,
        };
    });
}

function normalizeValue(value) {
    if (value === undefined || value === null || isNaN(value)) return 0;
    if (value > 1) return Math.min(1, value / 100);
    return Math.max(0, Math.min(1, value));
}

function validateCounters(counters) {
    if (!Array.isArray(counters)) return [];

    return counters.filter(c => {
        const heroA = getHeroById(c.heroA);
        const heroB = getHeroById(c.heroB);
        if (!heroA || !heroB) return false;
        const score = typeof c.score === 'number' ? c.score : 5;
        return score >= 0 && score <= 10;
    }).map(c => ({
        ...c,
        score: Math.max(0, Math.min(10, c.score)),
    }));
}

function validateSynergies(synergies) {
    if (!Array.isArray(synergies)) return [];

    return synergies.filter(s => {
        const heroA = getHeroById(s.heroA);
        const heroB = getHeroById(s.heroB);
        if (!heroA || !heroB) return false;
        const score = typeof s.score === 'number' ? s.score : 5;
        return score >= 0 && score <= 10;
    }).map(s => ({
        ...s,
        score: Math.max(0, Math.min(10, s.score)),
    }));
}

// ============================================================
// GETTERS
// ============================================================

export function getRankStats() { return dataState.rankStats; }
export function getTournamentStats() { return dataState.tournamentStats; }
export function getManualStats() { return dataState.manualStats; }
export function getCounters() { return dataState.counters; }
export function getSynergies() { return dataState.synergies; }
export function getDataState() { return dataState; }
export function isDataLoaded() { return dataState.isLoaded; }

export function getHeroStats(heroId, source = null) {
    let stats = [];
    if (source === null || source === 'rank') {
        stats = stats.concat(dataState.rankStats.filter(s => s.heroId === heroId));
    }
    if (source === null || source === 'tournament') {
        stats = stats.concat(dataState.tournamentStats.filter(s => s.heroId === heroId));
    }
    if (source === null || source === 'manual') {
        stats = stats.concat(dataState.manualStats.filter(s => s.heroId === heroId));
    }
    return stats;
}

export function getCounterScore(heroIdA, heroIdB) {
    const counter = dataState.counters.find(c => c.heroA === heroIdA && c.heroB === heroIdB);
    return counter ? Math.max(0, Math.min(10, counter.score)) : 0;
}

export function getSynergyScore(heroIdA, heroIdB) {
    const synergy = dataState.synergies.find(s =>
        (s.heroA === heroIdA && s.heroB === heroIdB) ||
        (s.heroA === heroIdB && s.heroB === heroIdA)
    );
    return synergy ? Math.max(0, Math.min(10, synergy.score)) : 0;
}

export function getConfidenceLevel(sampleSize) {
    if (sampleSize >= 1000) return 'HIGH';
    if (sampleSize >= 100) return 'MEDIUM';
    if (sampleSize >= 10) return 'LOW';
    return 'VERY_LOW';
}

export function getAvailablePatches() {
    const patches = new Set();
    dataState.rankStats.forEach(s => patches.add(s.patch));
    dataState.tournamentStats.forEach(s => patches.add(s.patch));
    dataState.manualStats.forEach(s => patches.add(s.patch));
    return Array.from(patches).filter(p => p !== 'unknown' && p !== 'latest').sort().reverse();
}