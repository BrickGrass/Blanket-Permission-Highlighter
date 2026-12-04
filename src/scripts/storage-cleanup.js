browser.runtime.onInstalled.addListener(async function () {
    // Only attempt to clear storage once every 12 hours
    await browser.alarms.create("bp-storage-cleanup-alarm", {
        periodInMinutes: 720,
        persistAcrossSessions: true
    })
});

browser.alarms.onAlarm.addListener(async function() {
    console.log("Cleaning up expired cache keys");
    browser.storage.local.get().then((items) => {
        for (let [key, value] of Object.entries(items)) {
            if (value.age < _1_day_ago) {
                browser.storage.local.remove([key]);
                console.log(`Removed key ${key} from cache`);
            }
        }
    });
    console.log("Finished cleaning up expired cache keys");
})