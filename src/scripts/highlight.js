// Checks if a user is in the local cache, returns true if user is found in cache, false if not
// If the user is in the cache, the callback is called with exists to set their bp status
async function check_storage(username, context, callback) {
    const sync_result = await browser.storage.sync.get(["bp_orphan_enabled", "bp_additional_users"]);
    if (username === "orphan_account") {
        const orphan_bp_enabled = sync_result.hasOwnProperty("bp_orphan_enabled")
            ? sync_result.bp_orphan_enabled
            : false;
        callback.call(context, {exists: orphan_bp_enabled});
        return true;
    }

    if (sync_result.hasOwnProperty("bp_additional_users")) {
        const additional_users = sync_result.bp_additional_users;
        if (Array.isArray(additional_users) && additional_users.includes(username.toLowerCase())) {
            callback.call(context, { exists: true });
            return true;
        }
    }

    const local_result = await browser.storage.local.get([username]);
    if (!local_result.hasOwnProperty(username)) {
        // user not found in cache and is not orphan account, api must be checked
        return false;
    }

    const cached_user = local_result[username];
    if (cached_user.age <= _1_day_ago) {
        // cached data has expired, api must be checked
        return false;
    }

    // valid cached data, no need to query api
    callback.call(context, { exists: cached_user.exists });
    return true;
}

// Checks the local cache and then the single user api endpoint to see if a user has bp
async function bp_exists(username, context, callback) {
    const in_storage = await check_storage(username, context, callback)
    if (in_storage) {
        return;
    }

    $.ajax(
        `https://brickgrass.uk/bp_api/author_exists/${username}`,
        {context: context}
    ).done(callback).done(function(data) {
        if (storage_enabled) {
            if (data.exists) {
                browser.storage.local.set({ [username]: { exists: true, age: Date.now() } });
            } else {
                browser.storage.local.set({ [username]: { exists: false, age: Date.now() } });
            }
        }
    });
}

// Check if a user has an fpslist.org entry, returns the url if so
function bp_fetch(username, callback) {
    $.ajax(
        `https://brickgrass.uk/bp_api/author_data/${username}`
    ).done(callback);
}

async function minimise_article(article) {
    var result = await browser.storage.sync.get(["bp_minimise_articles"]);
    const minimise_articles = result.bp_minimise_articles !== undefined ? result.bp_minimise_articles : true;
    if (!minimise_articles) {
        // Old article hiding behaviour
        $(article).addClass("filtered-work-old");
    } else {
        $(article).addClass("filtered-work");
    }
}

// Highlights the username links of bp authors, and minimises/hides works based on filtering settings
function modify_style(data) {
    if (data.exists) {
        for (const tag of this.tags) {
            $(tag).addClass("highlighted-user")
        }
    } else {
        for (const tag of this.tags) {
            if (!($(tag).attr("rel") === "author")) {
                continue;
            }

            var article = $(tag).closest("li[role=article]");
            minimise_article(article);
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
    $("li[role=article]").each(function () {
        $(this).children().each(function() {
            if ($(this).is("div.header.module")) {
                $(this).after("<a class='bp-unhide-article' href='#'>Unhide non-bp work</a>");
                return;
            }
        })
    })

    $("a.bp-unhide-article").on("click", function (event) {
        event.preventDefault();
        var hidden_article = $(this).closest("li[role=article]");
        $(hidden_article).removeClass("filtered-work");
    });
}

function alterAo3FilterForm(filteringEnabled) {
    $(".filters .options > ul").append(ao3_filter_html);
    $(".filters .more.group > dl").prepend(`<dd>${ao3_filter_html}</dd>`);
    $("form[action='/bookmarks/search'] fieldset dl").append(ao3_search_filter_html);
    $("form[action='/works/search'] fieldset dl").append(ao3_search_filter_html);

    $("#bp_filter").prop("checked", filteringEnabled);
    $("#bp_filter").on("change", function() {
            browser.storage.sync.set({ bp_filtering_enabled: this.checked });
        }
    );
}

function insertFPSListUrl() {
    let m = window.location.href.match(user_regex);
    if (m === null) {
        return;
    }

    bp_fetch(m[1], function(data) {
        if (data.message === "not found") {
            return
        }

        $("#dashboard ul").first().append(
            `<li><a href="${data.author}&target=blank">FPS List Entry</a></li>`
        )
    });
}

function isArchiveUser(hrefText, fullText) {
    const m = hrefText.match(user_regex);

    if (m === null) {
        return false;
    }

    const username = m[1];
    const pseud = m[3];
    if (pseud !== undefined) {
        if (!fullText.includes(decodeURI(pseud))) {
            return false;
        }
    } else {
        if (!fullText.includes(decodeURI(username))) {
            return false;
        }
    }

    return username;
}

$(async function() {
    var users = {};

    const result = await browser.storage.sync.get(["bp_filtering_enabled", "bp_orphan_enabled", "bp_highlight_colour"]);
    const filtering_enabled = result.bp_filtering_enabled !== undefined ? result.bp_filtering_enabled : false;
    const orphan_bp_enabled = result.bp_orphan_enabled !== undefined ? result.bp_orphan_enabled : false;
    const highlight_colour = result.bp_highlight_colour !== undefined ? result.bp_highlight_colour : "#0f782d";

    // Insert our stylesheet - we do this dynamically so that the highlight colour can change dynamically!
    $("head").append(getStylesheet(highlight_colour, filtering_enabled))

    addUnhideArticleButtons();
    alterAo3FilterForm(filtering_enabled);

    // Find all mentions of archive users by iterating all links in page
    $("a").each(function() {
        const username = isArchiveUser(this.href, this.text);
        if (username === false) {
            return;
        }

        // Don't highlight usernames that only appear in the kudos section
        if($(this).parents("#kudos").length > 0) {
            return;
        }

        if (users.hasOwnProperty(username)) {
            users[username].push(this);
        } else {
            users[username] = [this];
        }
    });

    // Check all users found for bp
    var not_in_storage = [];
    for (const [un, tags] of Object.entries(users)) {
        var in_storage = await check_storage(un, {"tags": tags}, modify_style);
        if (!in_storage) {
            not_in_storage.push(un);
        }
    }

    if (not_in_storage.length > 0) {
        $.ajax(
            "https://brickgrass.uk/bp_api/authors_exist",
            {
                type: "POST",
                data: JSON.stringify({authors: not_in_storage}),
                contentType: 'application/json'
            }
        ).done(function(data) {
            for (const un of data.exist) {
                browser.storage.local.set({ [un]: { exists: true, age: Date.now() } });
                modify_style.call({"tags": users[un]}, {"exists": un});
            }

            for (const un of data.dont_exist) {
                browser.storage.local.set({ [un]: { exists: false, age: Date.now() } });
                modify_style.call({"tags": users[un]}, {});
            }
        })
    }

    // If orphan user blanket permission is disabled, works by Anonymous users need to be hidden
    if (!orphan_bp_enabled) {
        $("li[role=article]").each(function() {
            let text = $(this).find("h4.heading").text();
            text = text.replace(/\r?\n|\r/g, " "); // remove newlines
            text = text.replace(/  +/g, " "); // multiple spaces -> single space
          	if (text.includes("by Anonymous")) {
                minimise_article(this);
            }
        });
    }

    // check if on profile, add link to FPS List entry if so
    insertFPSListUrl();
});

// Highlight users in comments after they are dynamically loaded
waitForKeyElements("#comments_placeholder a", function(jNode) {
    var node = jNode.context;

    const username = isArchiveUser(node.href, node.text);
    if (username === false) {
        return;
    }

    bp_exists(username, {"tags": [node]}, modify_style);
}, false);

// Listen for settings changes
browser.storage.onChanged.addListener(async (changes, area) => {
    if (area === 'sync') {
        for (let [key, { oldValue, newValue }] of Object.entries(changes)) {
            console.log(
                `Storage key "${key}" in namespace "${area}" changed.`,
                `Old value was "${oldValue}", new value is "${newValue}".`
            );

            if (key === "bp_highlight_colour") {
                const result = await browser.storage.sync.get(["bp_filtering_enabled"]);
                const filteringEnabled = result.bp_filtering_enabled !== undefined ? result.bp_filtering_enabled : false;
                $("#bpStyles").replaceWith(getStylesheet(newValue, filteringEnabled));
            }

            if (key === "bp_filtering_enabled") {
                const result = await browser.storage.sync.get(["bp_highlight_colour"]);
                const highlightColour = result.bp_highlight_colour !== undefined ? result.bp_highlight_colour : "#0f782d";
                $("#bpStyles").replaceWith(getStylesheet(highlightColour, newValue));
            }

            // TODO: Make additional highlighting users happen in real time!
        }
    }
});