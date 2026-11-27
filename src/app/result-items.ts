interface ResultItem {
  key: string;
  text: string;
  icon: string;
}

// Keep the existing item-N fields readable, including icons and gaps after removal.
export function readResultItems(fields: Record<string, string>): ResultItem[] {
  const keys = new Set<string>();
  for (const field of Object.keys(fields)) {
    const match = /^(item-([1-9]\d*))(?:-icon)?$/.exec(field);
    if (match && Number.isSafeInteger(Number(match[2]))) keys.add(match[1]);
  }
  if (!keys.size) keys.add('item-1');
  return [...keys]
    .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
    .map(key => ({ key, text: fields[key] || '', icon: fields[`${key}-icon`] || '' }));
}
