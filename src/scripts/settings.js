async function populateForm() {
    const { filteringEnabled, minimiseArticles, orphanBpEnabled, highlightColour, additionalUsers } = await getSettings();

    const checkbox_values = [filteringEnabled, minimiseArticles, orphanBpEnabled];
    const checkboxes = $("#bp-settings input[type=checkbox]");
    for (let i = 0; i < checkboxes.length; i++) {
        $(checkboxes[i]).prop("checked", checkbox_values[i]);
    }
    $("#colour-hex").val(highlightColour);
    $("#colour-swatch").css("background-color", highlightColour);
    $("#colour-picker").val(highlightColour);
    $("#additional-users").val(additionalUsers.join("\n"));
}

$(async function() {
    if (IS_FIREFOX) {
        $(".firefox-colour-wrapper").show();
        $(".non-firefox-colour-wrapper").hide();
    } else {
        $(".non-firefox-colour-wrapper").show();
        $(".firefox-colour-wrapper").hide();
    }

    await populateForm();
})

$("#enable-filter").on("change", function() {
    chrome.storage.sync.set({ [BP_FILTERING_ENABLED]: $("#enable-filter").is(":checked") });
});
$("#enable-minimisation").on("change", function() {
    chrome.storage.sync.set({ [BP_MINIMISE_ARTICLES]: $("#enable-minimisation").is(":checked") });
});
$("#enable-orphan-bp").on("change", function() {
    chrome.storage.sync.set({ [BP_ORPHAN_ENABLED]: $("#enable-orphan-bp").is(":checked") });
});
$("#colour-hex").on("change", function() {
    var new_colour = $("#colour-hex").val();
    if (!new_colour.startsWith("#")) {
        new_colour = `#${new_colour}`;
    }
    if (/^#([0-9A-F]{3}){1,2}$/i.test(new_colour)) {
        chrome.storage.sync.set({ [BP_HIGHLIGHT_COLOUR]: new_colour });
        $("#colour-warning").css({"display": "none"});
        $("#colour-swatch").css("background-color", new_colour);
    } else {
        $("#colour").val("");
        $("#colour-warning").css({"display": "initial"});
        $("#colour-swatch").css("background-color", "#fff");
    }
})
$("#colour-picker").on("change", function() {
    chrome.storage.sync.set({ [BP_HIGHLIGHT_COLOUR]: $("#colour-picker").val() });
})
$("#reset-colour").on("click", function() {
    const defaultColour = getDefaultSetting(BP_HIGHLIGHT_COLOUR);
    console.log(defaultColour);
    chrome.storage.sync.set({ [BP_HIGHLIGHT_COLOUR]: defaultColour });
    $("#colour-hex").val(defaultColour);
    $("#colour-swatch").css("background-color", defaultColour);
    $("#colour-picker").val(defaultColour);
})
$("#additional-users").on("change", function() {
    const additional_users = $("#additional-users").val().split("\n");
    const additional_users_trimmed = additional_users
        .map((user) => user.trim().toLowerCase())
        .filter((user) => user !== "");
    chrome.storage.sync.set({ [BP_ADDITIONAL_USERS]: additional_users_trimmed });
});
