const BP_FILTERING_ENABLED = "bp_filtering_enabled";
const BP_MINIMISE_ARTICLES = "bp_minimise_articles";
const BP_ORPHAN_ENABLED = "bp_orphan_enabled";
const BP_HIGHLIGHT_COLOUR = "bp_highlight_colour";
const BP_ADDITIONAL_USERS = "bp_additional_users";

const SETTINGS_SCHEMA = {
    filteringEnabled: { key: BP_FILTERING_ENABLED, default: false},
    minimiseArticles: { key: BP_MINIMISE_ARTICLES, default: true },
    orphanBpEnabled:  { key: BP_ORPHAN_ENABLED,    default: false },
    highlightColour:  { key: BP_HIGHLIGHT_COLOUR,  default: "#0f782d" },
    additionalUsers:  { key: BP_ADDITIONAL_USERS,  default: [] },
}

const BP_SETTING_KEYS = Object.values(SETTINGS_SCHEMA).map(s => s.key);

let cachedSettingsPromise = null;

function getSettings() {
    if (cachedSettingsPromise !== null) {
        return cachedSettingsPromise;
    }

    cachedSettingsPromise = (async () => {
        const result = await browser.storage.sync.get(BP_SETTING_KEYS);
        const settings = {};

        for (const [prop, { key, default: defaultValue }] of Object.entries(SETTINGS_SCHEMA)) {
            settings[prop] = result[key] ?? defaultValue;
        }

        return settings;
    })();
    return cachedSettingsPromise;
}

function getDefaultSetting(key) {
    const item = Object.values(SETTINGS_SCHEMA).filter(schemaItem => schemaItem.key === key)[0];
    return item?.default;
}

function invalidateSettingsCache() {
    cachedSettingsPromise = null;
}

const BP_LAST_CACHE_CLEANUP = "bp_last_cache_cleanup";
async function cleanExpiredCacheIfNeeded() {
    const now = Date.now();
    const result = await browser.storage.local.get(BP_LAST_CACHE_CLEANUP);
    const lastCleanup = result[BP_LAST_CACHE_CLEANUP] ?? 0;

    if (now - lastCleanup < _12_hours_ms) {
        return;
    }

    console.log("Cleaning up expired cache keys");
    await browser.storage.local.set({ [BP_LAST_CACHE_CLEANUP]: now });

    const allCacheItems = await browser.storage.local.get();
    const expiredKeys = [];

    for (const [key, value] of Object.entries(allCacheItems)) {
        if (key === BP_LAST_CACHE_CLEANUP) {
            continue;
        }

        if (!value || typeof value.age !== "number" || value.age < _1_day_ago) {
            expiredKeys.push(key);
        }
    }

    if (expiredKeys.length > 0) {
        await browser.storage.local.remove(expiredKeys);
    }

    console.log(`Finished cleaning up ${expiredKeys.length} expired cache keys`);
}