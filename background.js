chrome.action.onClicked.addListener(async (currentTab) => {
  try {
    const tabs = await chrome.tabs.query({ windowType: "normal" });
    const candidates = tabs.filter(
      (tab) => tab.id >= 0 && tab.id !== currentTab.id
    );

    if (candidates.length === 0) {
      return;
    }

    const index = Math.floor(Math.random() * candidates.length);
    const selectedTab = await chrome.tabs.update(candidates[index].id, {
      active: true
    });

    if (selectedTab && selectedTab.windowId !== currentTab.windowId) {
      await chrome.windows.update(selectedTab.windowId, { focused: true });
    }
  } catch (error) {
    console.warn("Random Tab could not switch tabs.", error);
  }
});
