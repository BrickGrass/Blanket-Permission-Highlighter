const pageUsers = {};

// Checks if a user can be found in the local cache. If they have bp, return true.
// If they do not have bp, return false. If they are not in the cache, return null.
async function checkCache(username, localCache = null) {
    const { orphanBpEnabled, additionalUsers } = await getSettings();

    if (username === "orphan_account" && orphanBpEnabled) {
        return true;
    }

    if (additionalUsers.includes(username.toLowerCase())) {
        return true;
    }

    const storageData = localCache ?? await browser.storage.local.get(username);
    if (!Object.hasOwn(storageData, username)) {
        // not in cache
        return null;
    }

    const cacheRecord = storageData[username];
    if (cacheRecord.age <= _1_day_ago) {
        // cache record has expired
        return null;
    }

    return cacheRecord.exists;
}

async function fetchJson(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return await response.json();
}

// Checks the single user api endpoint to see if a user has bp
async function checkIfUserHasBP(username) {
    const data = await fetchJson(`${api_endpoint}/author_exists/${username}`);
    await browser.storage.local.set({ [username]: { exists: data.exists, age: Date.now() } });
    return data.exists;
}

// Checks the many user api endpoint to see which have bp
async function checkIfUsersHaveBP(usernames) {
    return await fetchJson(`${api_endpoint}/authors_exist`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({authors: usernames}),
    });
}

// Check if a user has an fpslist.org entry, returns the url if so
async function getBPUserFpslistUrl(username) {
    return await fetchJson(`${api_endpoint}/author_data/${username}`);
}

async function minimiseArticle(article) {
    const { minimiseArticles } = await getSettings();
    if (!minimiseArticles) {
        // Old article hiding behaviour
        $(article).addClass("filtered-work-old");
    } else {
        $(article).addClass("filtered-work");
    }
}

// Highlights the username links of bp authors, and minimises/hides works based on filtering settings
async function modifyStyle(exists, tags) {
    const { minimiseArticles } = await getSettings();
    const filterClass = minimiseArticles ? "filtered-work" : "filtered-work-old";

    for (const tag of tags) {
        if (exists) {
            $(tag).addClass("highlighted-user");
            if ($(tag).attr("rel") === "author") {
                $(tag).closest("li[role=article]").removeClass("filtered-work filtered-work-old");
            }
        } else {
            $(tag).removeClass("highlighted-user");
            if ($(tag).attr("rel") === "author") {
                $(tag).closest("li[role=article]").addClass(filterClass);
            }
        }
    }
}

function getStylesheet(highlight_colour, filtering_enabled) {
    const filteringStyles = `
        li[role=article].filtered-work .bp-unhide-article {
            display: block;
            float: right;
        }

        li[role=article].filtered-work > div.header.module {
            min-height: 0;
        }

        li[role=article].filtered-work > *:not(.bp-unhide-article),
        li[role=article].filtered-work-old,
        li[role=article].filtered-work > div.header.module h4.heading,
        li[role=article].filtered-work > div.header.module h5.fandoms.heading,
        li[role=article].filtered-work > div.header.module ul.required-tags,
        li[role=article].filtered-work > div.header.module p.datetime {
            display: none;
        }`;

    return `
    <style id="bpStyles">
        a.highlighted-user {
            color: ${highlight_colour} !important;
        }

        li[role=article] .bp-unhide-article {
            display: none;
        }

        ${filtering_enabled ? filteringStyles : ""}
    </style>`
}

function addUnhideArticleButtons() {
    $("li[role=article] > div.header.module").after(
        "<a class='bp-unhide-article' href='#'>Unhide non-bp work</a>"
    );

    $(document).on("click", "a.bp-unhide-article", function(event) {
        event.preventDefault();
        $(this).closest("li[role=article]").removeClass("filtered-work");
    })
}

async function alterAo3FilterForm() {
    const { filteringEnabled } = await getSettings();

    $(".filters .options > ul").append(ao3_filter_html);
    $(".filters .more.group > dl").prepend(`<dd>${ao3_filter_html}</dd>`);
    $("form[action='/bookmarks/search'] fieldset dl").append(ao3_search_filter_html);
    $("form[action='/works/search'] fieldset dl").append(ao3_search_filter_html);

    $("#bp_filter").prop("checked", filteringEnabled);
    $("#bp_filter").on("change", function() {
            browser.storage.sync.set({ [BP_FILTERING_ENABLED]: this.checked });
        }
    );
}

// Add link to FPS List entry if on profile page
async function insertFPSListUrl() {
    let m = window.location.href.match(user_regex);
    if (m === null) {
        return;
    }

    const data = await getBPUserFpslistUrl(m[1]);
    if (data.message === "not found") {
        return
    }

    $("#dashboard ul").first().append(
        `<li><a href="${data.author}&target=blank">FPS List Entry</a></li>`
    )
}

function isArchiveUser(hrefText, fullText) {
    const m = hrefText.match(user_regex);

    if (m === null) {
        return false;
    }

    const username = m[1];
    const pseud = m[3];

    const targetName = pseud !== undefined ? pseud : username;
    if (!fullText.includes(decodeURI(targetName))) {
        return false;
    }

    return username.toLowerCase();
}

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
    const { highlightColour, filteringEnabled, orphanBpEnabled } = await getSettings();

    // Insert our stylesheet - we do this dynamically so that the highlight colour can change dynamically!
    $("head").append(getStylesheet(highlightColour, filteringEnabled))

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
        $("#bpStyles").replaceWith(getStylesheet(settings.highlightColour, settings.filteringEnabled));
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