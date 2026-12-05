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
    if (cachedSettingsPromise) {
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
}

function invalidateSettingsCache() {
    cachedSettingsPromise = null;
}
