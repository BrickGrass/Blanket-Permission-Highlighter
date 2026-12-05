const pageUsers = {};

function trackUserLink(linkElement) {
    const username = isArchiveUser(linkElement.href, linkElement.text);
    if (username === false) {
        return false;
    }

    // Don't highlight usernames that only appear in the kudos section
    if ($(linkElement).parents("#kudos").length > 0) {
        return false;
    }

    if (!Object.hasOwn(pageUsers, username)) {
        pageUsers[username] = [];
    }
    pageUsers[username].push(linkElement);
    return username;
}

$(async function() {
    // Insert our stylesheet - we do this dynamically so that the highlight colour can change dynamically!
    await updateStylesheet();
    addUnhideArticleButtons();
    await alterAo3FilterForm();
    insertFPSListUrl();

    $("a").each(function() {
        trackUserLink(this);
    })

    // Check all users found for bp
    const localCache = await browser.storage.local.get(Object.keys(pageUsers));
    var notInCache = [];
    for (const [un, links] of Object.entries(pageUsers)) {
        const hasBP = await checkCache(un, localCache);
        if (hasBP === null) {
            notInCache.push(un);
        } else {
            modifyStyle(hasBP, links);
        }
    }

    if (notInCache.length > 0) {
        try {
            const cacheUpdates = {};
            const now = Date.now();
            const data = await checkIfUsersHaveBP(notInCache);

            for (const un of data.exist) {
                cacheUpdates[un] = { exists: true, age: now };
                modifyStyle(true, pageUsers[un]);
            }

            for (const un of data.dont_exist) {
                cacheUpdates[un] = { exists: false, age: now };
                modifyStyle(false, pageUsers[un]);
            }

            await browser.storage.local.set(cacheUpdates);
        } catch (error) {
            console.error("Failed to check authors!", error);
        }
    }

    // If orphan user blanket permission is disabled, works by Anonymous users need to be hidden
    const { orphanBpEnabled } = await getSettings();
    if (!orphanBpEnabled) {
        $("li[role=article]").each(function() {
            let text = $(this).find("h4.heading").text();
            text = text.replace(/\r?\n|\r/g, " "); // remove newlines
            text = text.replace(/  +/g, " "); // multiple spaces -> single space
          	if (text.includes("by Anonymous")) {
                minimiseArticle(this);
            }
        });
    }
});

// Highlight users in comments after they are dynamically loaded
waitForKeyElements("#comments_placeholder a", async function(jNode) {
    var node = jNode[0];

    const username = trackUserLink(node);
    if (username === false) {
        return;
    }

    let hasBP = await checkCache(username);
    if (hasBP === null) {
        try {
            hasBP = await checkIfUserHasBP(username);
        } catch (error) {
            console.error(`Error checking BP status for ${username}:`, error);
            return;
        }
    }
    modifyStyle(hasBP, [node]);
}, false);

// Listen for settings changes
browser.storage.onChanged.addListener(async (changes, area) => {
    if (area !== "sync") {
        return;
    }

    invalidateSettingsCache();
    const settings = await getSettings();

    if (changes[BP_HIGHLIGHT_COLOUR] || changes[BP_FILTERING_ENABLED]) {
        await updateStylesheet();
    }

    if (changes[BP_FILTERING_ENABLED]) {
        $("#bp_filter").prop("checked", settings.filteringEnabled);
    }

    if (changes[BP_ADDITIONAL_USERS]) {
        const oldUsers = new Set(changes[BP_ADDITIONAL_USERS].oldValue ?? []);
        const newUsers = new Set(changes[BP_ADDITIONAL_USERS].newValue ?? []);

        // Newly added users
        for (const username of newUsers) {
            if (oldUsers.has(username) || !Object.hasOwn(pageUsers, username)) {
                continue;
            }
            await modifyStyle(true, pageUsers[username]);
        }

        // Removed users
        for (const username of oldUsers) {
            if (newUsers.has(username) || !Object.hasOwn(pageUsers, username)) {
                continue;
            }
            let hasBP = await checkCache(username);
            if (hasBP === null) {
                try {
                    hasBP = await checkIfUserHasBP(username);
                } catch (error) {
                    console.error(`Failed to re-check BP status for ${username}:`, error);
                    continue;
                }
            }
            await modifyStyle(hasBP, pageUsers[username]);
        }
    }
});