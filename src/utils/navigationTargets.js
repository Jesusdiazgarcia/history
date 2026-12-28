export function openNavigationDetails(anchor) {
  if (!anchor) return;
  if (anchor.tagName === 'DETAILS') anchor.open = true;
  for (let parent = anchor.parentElement; parent; parent = parent.parentElement) {
    if (parent.tagName === 'DETAILS') parent.open = true;
  }
}
