function getSavedOrDefault (setting, defaultSetting) {
    if (setting !== undefined) {
        return setting;
    }
    return defaultSetting;
}

chrome.storage.sync.get([
    "bp_filtering_enabled",
    "bp_minimise_articles",
    "bp_orphan_enabled",
    "bp_highlight_colour",
    "bp_additional_users"
]).then((result) => {
    const filtering_enabled = getSavedOrDefault(result.bp_filtering_enabled, false);
    const minimise_articles = getSavedOrDefault(result.bp_minimise_articles, true);
    const orphan_bp_enabled = getSavedOrDefault(result.bp_orphan_enabled, false);
    const highlight_colour = getSavedOrDefault(result.bp_highlight_colour, "#0f782d");
    const additional_users = getSavedOrDefault(result.bp_additional_users, []);

    const checkbox_values = [filtering_enabled, minimise_articles, orphan_bp_enabled];
    const checkboxes = $("#bp-settings input[type=checkbox]");
    for (let i = 0; i < checkboxes.length; i++) {
        $(checkboxes[i]).prop("checked", checkbox_values[i]);
    }
    $("#colour-hex").val(highlight_colour);
    $("#colour-picker").val(highlight_colour);
    $("#additional-users").val(additional_users.join("\n"));
});

$("#enable-filter").on("change", function() {
    chrome.storage.sync.set({ bp_filtering_enabled: $("#enable-filter").is(":checked") });
});
$("#enable-minimisation").on("change", function() {
    chrome.storage.sync.set({ bp_minimise_articles: $("#enable-minimisation").is(":checked") });
});
$("#enable-orphan-bp").on("change", function() {
    chrome.storage.sync.set({ bp_orphan_enabled: $("#enable-orphan-bp").is(":checked") });
});
$("#colour-hex").on("change", function() {
    var new_colour = $("#colour-hex").val();
    if (/^#([0-9A-F]{3}){1,2}$/i.test(new_colour)) {
        chrome.storage.sync.set({ bp_highlight_colour: $("#colour-hex").val() });
        $("#colour-warning").css({"display": "none"});
    } else {
        $("#colour").val("");
        $("#colour-warning").css({"display": "initial"});
    }
})
$("#colour-picker").on("change", function() {
    chrome.storage.sync.set({ bp_highlight_colour: $("#colour-picker").val() });
})
$("#additional-users").on("change", function() {
    const additional_users = $("#additional-users").val().split("\n");
    const additional_users_trimmed = additional_users
        .map((user) => user.trim().toLowerCase())
        .filter((user) => user !== "");
    chrome.storage.sync.set({ bp_additional_users: additional_users_trimmed });
});

$(function() {
    if (IS_FIREFOX) {
        $(".firefox-colour-wrapper").show();
        $(".non-firefox-colour-wrapper").hide();
    } else {
        $(".non-firefox-colour-wrapper").show();
        $(".firefox-colour-wrapper").hide();
    }
})