const EXT_PROTOCOL = browser.runtime.getURL("").split(":")[0];

const IS_FIREFOX = EXT_PROTOCOL === "moz-extension";
const IS_CHROMIUM = EXT_PROTOCOL === "chrome-extension";