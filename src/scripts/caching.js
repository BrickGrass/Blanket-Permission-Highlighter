async function clear_storage() {
    browser.storage.local.get().then((items) => {
        for (let [key, value] of Object.entries(items)) {
            if (value.age < _1_day_ago) {
                browser.storage.local.remove([key]);
            }
        }
    })
}

async function log_storage() {
    browser.storage.local.get().then((items) => {
        console.log(items);
    });
}