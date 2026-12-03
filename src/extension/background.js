const ATS_HOST_PATTERNS = [
  /boards\.greenhouse\.io/,
  /jobs\.lever\.co/,
  /ashbyhq\.com/,
  /myworkdayjobs\.com/,
];

// Relay DB-HIT payload from content.js to popup.js via storage
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'JOB_FOUND') {
    chrome.storage.local.set({
      currentJob: msg.job, currentHash: msg.hash,
      budgetHit: false, serverOffline: false,
    });
  }
  if (msg.type === 'JOB_NOT_FOUND') {
    chrome.storage.local.set({
      currentJob: null, currentHash: msg.hash,
      budgetHit: !!msg.budgetHit, serverOffline: false,
    });
  }
  if (msg.type === 'SERVER_OFFLINE') {
    chrome.storage.local.set({
      currentJob: null, currentHash: null,
      budgetHit: false, serverOffline: true,
    });
  }
  sendResponse({ ok: true });
  return true;
});

// Re-inject content.js on SPA client-side navigation (Greenhouse + Lever use SPA routing)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url) return;
  if (!ATS_HOST_PATTERNS.some(re => re.test(changeInfo.url))) return;
  chrome.scripting.executeScript({ target: { tabId }, files: ['spark-md5.min.js', 'content.js'] });
});
