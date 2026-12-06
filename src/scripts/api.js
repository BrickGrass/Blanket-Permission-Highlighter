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

async function fetchJsonFromApi(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return await response.json();
}

// Checks the single user api endpoint to see if a user has bp
async function checkIfUserHasBP(username) {
    const data = await fetchJsonFromApi(`${api_endpoint}/author_exists/${username}`);
    await browser.storage.local.set({ [username]: { exists: data.exists, age: Date.now() } });
    return data.exists;
}

// Checks the many user api endpoint to see which have bp
async function checkIfUsersHaveBP(usernames) {
    return await fetchJsonFromApi(`${api_endpoint}/authors_exist`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({authors: usernames}),
    });
}

// Check if a user has an fpslist.org entry, returns the url if so
async function getBPUserFpslistUrl(username) {
    return await fetchJsonFromApi(`${api_endpoint}/author_data/${username}`);
}