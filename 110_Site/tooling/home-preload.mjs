// Next emits font hints ahead of blocking CSS and may also retain a second copy.
// Keep one anonymous preload immediately after the homepage stylesheets.
export function orderHomePreload(html, path) {
  return html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => {
    let hint;
    const rest = head.replace(/<link\b[^>]*>/gi, tag => {
      if (tag.includes('href="' + path + '"') && /\srel="preload"/i.test(tag)
          && /\sas="font"/i.test(tag) && /\scrossorigin="anonymous"/i.test(tag)) {
        hint ??= tag;
        return '';
      }
      return tag;
    });
    const sheets = [...rest.matchAll(/<link\b[^>]*\srel="stylesheet"[^>]*>/gi)];
    if (!hint || !sheets.length) return head;
    const last = sheets.at(-1);
    const end = last.index + last[0].length;
    return rest.slice(0, end) + hint + rest.slice(end);
  });
}
