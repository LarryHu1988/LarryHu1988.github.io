"""Check local links and media in the exported site, including responsive variants."""
from html.parser import HTMLParser
from pathlib import Path
import json
import re
from urllib.parse import urljoin, urlsplit, unquote

site = Path(__file__).resolve().parents[2] / '114_Build/site'
files = {p.relative_to(site).as_posix() for p in site.rglob('*') if p.is_file()}
urls = set()
ids = {}
css_url = re.compile(r"""url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)""", re.I)


def css_urls(text):
    for match in css_url.finditer(text):
        yield next(value for value in match.groups() if value is not None).strip()


def add(page, raw):
    if not raw or raw.startswith(('data:', 'blob:')):
        return
    url = urlsplit(urljoin('https://larryhu.com/' + page, raw))
    if url.hostname not in ('larryhu.com', 'www.larryhu.com'):
        return
    path = unquote(url.path).lstrip('/')
    if path not in files:
        path = path.rstrip('/') + ('/' if path else '') + 'index.html'
    urls.add((page, path, unquote(url.fragment)))


class Links(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.manifest = False
        ids[page] = set()

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if data.get('id'):
            ids[self.page].add(data['id'])
        for key in ('src', 'href', 'poster', 'data-source', 'data-src'):
            add(self.page, data.get(key))
        if data.get('property') == 'og:image':
            add(self.page, data.get('content'))
        for key in ('srcset', 'imagesrcset'):
            for item in data.get(key, '').split(','):
                if item.strip():
                    add(self.page, item.split()[0])
        for item in css_urls(data.get('style', '')):
            add(self.page, item)
        self.manifest = tag == 'script' and data.get('id') == 'image-previews'

    def handle_data(self, text):
        if self.manifest:
            for path, image in json.loads(text).items():
                add(self.page, path)
                for item in [image, *image['variants']]:
                    add(self.page, item['src'])

    def handle_endtag(self, tag):
        if tag == 'script':
            self.manifest = False


for page in files:
    if page.endswith('.html'):
        parser = Links(page)
        parser.feed((site / page).read_text())
        parser.close()
    if page.endswith('.css'):
        for url in css_urls((site / page).read_text()):
            add(page, url)
    if page == 'sitemap.xml':
        for url in re.findall(r'<loc>(.*?)</loc>', (site / page).read_text()):
            add(page, url)
if 'index.html' not in ids:
    raise SystemExit('Build the static site before checking links')
broken = [(page, path, fragment) for page, path, fragment in urls if path not in files
          or (fragment and path in ids and fragment not in ids[path])]
print(f'{len(ids)} HTML pages, {len(files)} files, {len(urls)} local references, {len(broken)} broken')
for page, path, fragment in sorted(broken)[:30]:
    print(f'{page} -> {path}#{fragment}')
raise SystemExit(bool(broken))
