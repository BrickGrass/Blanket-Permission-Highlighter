// ==UserScript==
// @name         Blanket Permission highlighting
// @namespace    https://brickgrass.uk
// @version      2.9
// @description  Highlights authors on ao3 who have a blanket permission statement
// @author       BrickGrass
// @include      https://archiveofourown.org/*
// @require      http://ajax.googleapis.com/ajax/libs/jquery/3.6.1/jquery.min.js
// @require      https://cdn.jsdelivr.net/npm/js-cookie@rc/dist/js.cookie.min.js
// @updateURL    https://raw.githubusercontent.com/BrickGrass/Blanket-Permission-Highlighter/master/highlight.pub.user.js
// @downloadURL  https://raw.githubusercontent.com/BrickGrass/Blanket-Permission-Highlighter/master/highlight.pub.user.js
// @grant        GM.setValue
// @grant        GM.getValue
// @grant        GM.listValues
// @grant        GM.deleteValue
// @grant        GM.registerMenuCommand
// @require      https://raw.githubusercontent.com/BrickGrass/Blanket-Permission-Highlighter/master/extension-src/constants.js
// @require      https://raw.githubusercontent.com/BrickGrass/Blanket-Permission-Highlighter/master/extension-src/cookies.js
// @require      https://raw.githubusercontent.com/BrickGrass/Blanket-Permission-Highlighter/master/extension-src/caching.js
// @require      https://raw.githubusercontent.com/BrickGrass/Blanket-Permission-Highlighter/master/extension-src/settings.js
// @require      https://raw.githubusercontent.com/BrickGrass/Blanket-Permission-Highlighter/master/extension-src/waitForKeyElements.js
// ==/UserScript==

var users = {};

// Checks if a user can be found in the local cache. If they have bp, return true.
// If they do not have bp, return false. If they are not in the cache, return null.
async function check_cache(username) {
    if (username === "orphan_account" && orphan_bp_enabled) {
        return true;
    }

    const entry = read_storage(await GM.getValue(username));
    if (!entry.hasOwnProperty("exists") || !entry.hasOwnProperty("age")) {
        // not in cache
        return null;
    }

    if (entry.age < _1_day_ago) {
        // cache record has expired
        return null;
    }

    return entry.exists;
}

async function fetch_json_from_api(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return await response.json();
}

async function check_if_user_has_bp(username) {
    const data = await fetch_json_from_api(`https://brickgrass.uk/bp_api/author_exists/${username}`);
    GM.setValue(username, JSON.stringify([data.exists, Date.now()]));
    return data.exists;
}

async function check_if_users_have_bp(usernames) {
    return await fetch_json_from_api(`https://brickgrass.uk/bp_api/authors_exist`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({authors: usernames}),
    });
}

async function get_fpslist_url(username) {
    return await fetch_json_from_api(`https://brickgrass.uk/bp_api/author_data/${username}`);
}

function minimise_article(article) {
    if (!minimise_articles) {
        // Old article hiding behaviour
        $(article).css({display: "none"});
        return
    }

    // Minimisation of articles
    $(article).children().each(function () {
        if ($(this).is("div.header.module")) {
            $(this).after("<a class='bp-unhide-article' href='#' style='float: right'>Unhide non-bp work</a>")
            $(this).css({"min-height": 0});

            var article_title = $(this).children("h4.heading")[0];
            $(article_title).css({"margin-left": 0});

            var article_fandoms = $(this).children("h5.fandoms.heading")[0];
            $(article_fandoms).css({display: "none"});

            var article_req_tags = $(this).children("ul.required-tags")[0];
            $(article_req_tags).css({display: "none"});

            var article_datetime = $(this).children("p.datetime")[0];
            $(article_datetime).css({top: 0});

            return;
        }

        $(this).css({display: "none"});
    });
    $("a.bp-unhide-article").on("click", function (event) {
        event.preventDefault();
        var hidden_article = $(this).closest("li[role=article]");
        $(hidden_article).children().each(function () {
            if ($(this).is("div.header.module")) {
                $(this).css({"min-height": ""});

                var article_title = $(this).children("h4.heading")[0];
                $(article_title).css({"margin-left": ""});

                var article_fandoms = $(this).children("h5.fandoms.heading")[0];
                $(article_fandoms).css({display: ""});

                var article_req_tags = $(this).children("ul.required-tags")[0];
                $(article_req_tags).css({display: ""});

                var article_datetime = $(this).children("p.datetime")[0];
                $(article_datetime).css({top: ""});
            }
            $(this).css({display: ""});
        });
        $(this).css({display: "none"});
    });
}

// Highlights the username links of bp authors, and minimises/hides works based on filtering settings
function modify_style(exists, tags) {
    if (exists) {
        for (const tag of tags) {
            $(tag).css({color: highlight_colour});
        }
    } else {
        if (!filtering_enabled) {
            return;
        }

        for (const tag of tags) {
            if (!($(tag).attr("rel") === "author")) {
                continue;
            }

            var article = $(tag).closest("li[role=article]");
            minimise_article(article);
        }
    }
}

$(document).ready(async function() {
    // Remove expired keys from storage
    clear_storage();

    // If storage is disabled, fully clear storage
    if (!storage_enabled) {
        clear_all_storage();
    }

    // Add custom css
    let head = document.getElementsByTagName('head')[0];
    if (head) {
        let style = document.createElement('style');
        style.setAttribute('type', 'text/css');
        style.textContent = css;
        head.appendChild(style);
    }

    // Add filter to ao3 filter form, update cookie on every change event
    $(".filters .options > ul").append(ao3_filter_html);
    $(".filters .more.group > dl").prepend(`<dd>${ao3_filter_html}</dd>`);
    $("form[action='/bookmarks/search'] fieldset dl").append(ao3_search_filter_html);
    $("form[action='/works/search'] fieldset dl").append(ao3_search_filter_html);

    $("#bp_filter").prop("checked", filtering_enabled);
    $("#bp_filter").change(function() {
        filtering_enabled = this.checked;
        set_bool_cookie("bp_filtering_enabled", filtering_enabled);
        }
    );

    if (storage_enabled_str === undefined) {
        storage_undefined();
    }

    // Find all mentions of archive users by iterating all links in page
    $("a").each(function() {
        let m = this.href.match(user_regex);

      	// No match
        if (m === null) {
            return;
        }

      	if (m[3] != undefined) {
            // Check using specific pseudonym
            if (!this.text.includes(decodeURI(m[3]))) {
                return;
            }
        } else {
            // No pseudonym, check using username
            if (!this.text.includes(decodeURI(m[1]))) {
                return;
            }
        }

        // Don't highlight usersnames that only appear in the kudos section
        if($(this).parents("#kudos").length > 0) {
            return;
        }

        // Push username (not pseudonym) to list of users, no duplicates
        if (users.hasOwnProperty(m[1])) {
            users[m[1]].push(this);
        } else {
            users[m[1]] = [this];
        }
    });

    // Check all users found for bp
    var not_in_storage = [];
    for (const [un, tags] of Object.entries(users)) {
        const has_bp = await check_cache(un);
        if (has_bp === null) {
            not_in_storage.push(un);
        } else {
            modify_style(has_bp, tags);
        }
    }

    if (not_in_storage.length > 0) {
        const now = Date.now();
        try {
            const data = await check_if_users_have_bp(not_in_storage);

            for (const un of data.exist) {
                GM.setValue(un, JSON.stringify([true, now]));
                modify_style(true, users[un]);
            }

            for (const un of data.dont_exist) {
                GM.setValue(un, JSON.stringify([false, now]));
                modify_style(false, users[un]);
            }
        } catch (error) {
            console.error("Failed to check authors:", error);
        }
    }

    // If filtering is enabled, works by Anonymous users need to be hidden
    if (filtering_enabled && !orphan_bp_enabled) {
        $("li[role=article]").each(function() {
            let heading = $(this).find("h4.heading");
            let text = heading.text();
            text = text.replace(/\r?\n|\r/g, " "); // remove newlines
            text = text.replace(/  +/g, " "); // multiple spaces -> single space
          	if (text.includes("by Anonymous")) {
                minimise_article(this);
            }
        });
    }

    // check if on profile, add link to FPS List entry if so
    let m = window.location.href.match(user_regex);
    if (m === null) {
        return;
    }

    const data = await get_fpslist_url(m[1]);
    if (data.message === "not found") {
        return;
    }

    $("#dashboard ul").first().append(
        `<li><a href="${data.author}&target=blank">FPS List Entry</a></li>`
    )
});

// Highlight users in comments after they are dynamically loaded
waitForKeyElements("#comments_placeholder a", async function(jNode) {
    var node = jNode[0];

    const m = node.href.match(user_regex);
    if (m === null) {
        return;
    }

    const username = m[1];
    if (!node.text.includes(username)) {
        return;
    }

    let has_bp = await check_cache(username);
    if (has_bp === null) {
        try {
            has_bp = await check_if_user_has_bp(username);
        } catch (error) {
            console.error(`Error checking BP status for ${username}`, error);
            return;
        }
    }
    modify_style(has_bp, [node]);
}, false);
