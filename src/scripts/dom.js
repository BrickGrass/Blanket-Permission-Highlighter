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

async function getStylesheetContents(highlight_colour, filtering_enabled) {
    const { highlightColour, filteringEnabled } = await getSettings();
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

async function updateStylesheet() {
    const stylesheetContents = getStylesheetContents();
    if ($("#bpStyles").length < 1) {
        $("head").append(stylesheetContents);
    } else {
        $("#bpStyles").replace(stylesheetContents);
    }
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

    try {
        const data = await getBPUserFpslistUrl(m[1]);
    } catch (error) {
        console.error(`Could not fetch FPSList URL (if one exists) for user ${m[1]}:`, error);
        return;
    }

    if (data.message === "not found") {
        return;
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