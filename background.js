async function switchToRandomTab(currentTab) {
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
    console.warn("Tab Shuffle could not switch tabs.", error);
  }
}

const switchMenuId = "switch-random-tab";
const shufflingWindows = new Set();

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({
    id: switchMenuId,
    title: "Switch to a random tab",
    contexts: ["action"]
  });
});

chrome.contextMenus.onClicked.addListener(({ menuItemId }, tab) => {
  if (menuItemId === switchMenuId && tab) {
    return switchToRandomTab(tab);
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  const windowId = tab?.windowId;
  if (windowId == null || shufflingWindows.has(windowId)) {
    return;
  }

  shufflingWindows.add(windowId);
  try {
    const tabs = await chrome.tabs.query({ windowId, windowType: "normal" });
    tabs.sort((first, second) => first.index - second.index);

    // Shuffle each contiguous section so tabs stay pinned or in their group.
    let start = 0;
    while (start < tabs.length) {
      const first = tabs[start];
      let end = start + 1;
      while (end < tabs.length && tabs[end].pinned === first.pinned &&
             tabs[end].groupId === first.groupId) {
        end++;
      }
      await shuffleSection(tabs.slice(start, end), windowId);
      start = end;
    }
  } catch (error) {
    console.warn("Tab Shuffle could not finish shuffling tabs.", error);
  } finally {
    shufflingWindows.delete(windowId);
  }
});

async function shuffleSection(tabs, windowId) {
  const firstIndex = tabs[0].index;
  const order = [...tabs];
  for (let index = order.length - 1; index > 0; index--) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
  }

  for (const [position, tab] of order.entries()) {
    const targetIndex = firstIndex + position;
    if (tabs[position].id === tab.id) {
      continue;
    }

    const previousPosition = tabs.indexOf(tab);
    const [movingTab, destination] = await Promise.all([
      chrome.tabs.get(tab.id),
      chrome.tabs.get(tabs[position].id)
    ]);
    if (movingTab.windowId !== windowId || destination.windowId !== windowId ||
        destination.index !== targetIndex ||
        movingTab.index !== firstIndex + previousPosition || movingTab.pinned !== tab.pinned ||
        destination.pinned !== tab.pinned || movingTab.groupId !== tab.groupId ||
        destination.groupId !== tab.groupId) {
      throw new Error("The tab strip changed during the shuffle.");
    }

    const moved = await chrome.tabs.move(tab.id, { index: targetIndex });
    if (moved.index !== targetIndex || moved.groupId !== tab.groupId) {
      throw new Error("Chrome could not move the tab within its section.");
    }
    tabs.splice(previousPosition, 1);
    tabs.splice(position, 0, tab);
  }
}
