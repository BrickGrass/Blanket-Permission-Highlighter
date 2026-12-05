// Highlights the username links of bp authors, and minimises/hides works based on filtering settings
async function modifyStyle(exists, tags) {
    for (const tag of tags) {
        $(tag).toggleClass("highlighted-user", exists);

        if ($(tag).attr("rel") === "author") {
            const article = $(tag).closest("li[role=article]");
            await updateArticleVisibility(article);
        }
    }
}

function isAnonymous(article) {
    text = $(article).find("h4.heading").text();
    text = text.replace(/\r?\n|\r/g, " ").replace(/  +/g, " ");
    return text.includes("by Anonymous");
}

async function updateArticleVisibility(article) {
    const { orphanBpEnabled } = await getSettings();

    const hasHighlightedUser = $(article).find("a[rel='author'].highlighted-user").length > 0;

    if (hasHighlightedUser || (isAnonymous(article) && orphanBpEnabled)) {
        $(article).removeClass("filtered-work");
    } else {
        $(article).addClass("filtered-work");
    }
}

async function updateAnonymousArticles() {
    $("li[role=article]").each(async function() {
        if (isAnonymous(this)) {
            await updateArticleVisibility(this);
        }
    });
}

async function getStylesheetContents() {
    const { highlightColour, filteringEnabled, minimiseArticles } = await getSettings();
    let filteringStyles = "";
    if (filteringEnabled && minimiseArticles) {
        filteringStyles = `
            li[role=article].filtered-work .bp-unhide-article {
                display: block;
                float: right;
            }

            li[role=article].filtered-work > div.header.module {
                min-height: 0;
            }

            li[role=article].filtered-work > *:not(.bp-unhide-article),
            li[role=article].filtered-work > div.header.module h4.heading,
            li[role=article].filtered-work > div.header.module h5.fandoms.heading,
            li[role=article].filtered-work > div.header.module ul.required-tags,
            li[role=article].filtered-work > div.header.module p.datetime {
                display: none;
            }`;
    } else if (filteringEnabled && !minimiseArticles) {
        filteringStyles = `
            li[role=article].filtered-work {
                display: none;
            }`;
    }

    return `
    <style id="bpStyles">
        a.highlighted-user {
            color: ${highlightColour} !important;
        }

        li[role=article] .bp-unhide-article {
            display: none;
        }

        ${filteringStyles}
    </style>`
}

async function updateStylesheet() {
    const stylesheetContents = await getStylesheetContents();
    if ($("#bpStyles").length < 1) {
        $("head").append(stylesheetContents);
    } else {
        $("#bpStyles").replaceWith(stylesheetContents);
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

    let data = null;
    try {
        data = await getBPUserFpslistUrl(m[1]);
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