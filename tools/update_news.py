#!/usr/bin/env python3
"""Add new stories to news-data.js (the feed behind news.html).

Usage:
  python3 tools/update_news.py new-items.json          # add items
  python3 tools/update_news.py --remove <id> [<id>...] # take stories down

new-items.json is a list of objects:
  {"date": "YYYY-MM-DD", "category": "CSEP" | "India" | "World",
   "title": "...", "summary": "...", "source": "Publisher name",
   "url": "https://...", "image": "",
   "stat": {"value": "3-0", "label": "Final vs Paul Coll"}}

House rules (Inshorts style):
  - one card per story: headline, summary of 60 words or fewer, and a visual
    (a CSEP photo from assets/, or the stat shown as a mini infographic)
  - facts only, no opinions: no adjectives of judgement, no hype, no quoted
    opinions (who said what is left out); readers tap through for context

Rules enforced here:
  - summary at most 60 words, title at most 90 characters
  - url must be https (or a page of this site for CSEP stories)
  - image must be empty or a file under assets/ (never a publisher's photo)
  - stat is required: value max 12 characters, label max 40 characters
  - opinion and hype words are rejected (see OPINION_WORDS)
  - duplicates (same url, or same title) are skipped
  - the feed keeps the newest 80 stories
Prints a short report of what was added, skipped and dropped.
"""
import json, os, re, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FEED = os.path.join(ROOT, 'news-data.js')
PREFIX = 'window.CSEP_NEWS = '
HEADER = '// Squash news feed for news.html. Updated automatically every morning.\n// Each summary is written in our own words and links to the original story.\n'
MAX_ITEMS = 80
CATS = {'CSEP', 'India', 'World'}
OPINION_WORDS = ['historic', 'stunning', 'brilliant', 'dominant', 'dominating', 'thrilling',
                 'incredible', 'sensational', 'superb', 'impressive', 'remarkable', 'amazing', 'magnificent',
                 'epic', 'massive', 'huge', 'biggest', 'greatest', 'best-ever', 'legend', 'legendary',
                 'masterclass', 'shock', 'shocking', 'stuns', 'stunned', 'crushes', 'crushed', 'thrashes',
                 'thrashed', 'defining', 'proud', 'sadly', 'unfortunately', 'fairytale', 'dream', 'heartbreak',
                 'heartbreaking', 'sizzling', 'fantastic', 'glorious', 'scripts', 'scripted', 'must-watch',
                 'should', 'deserve', 'deserved', 'hailed', 'praised', 'slammed', 'believes', 'feels']


def load():
    text = open(FEED, encoding='utf-8').read()
    start = text.index(PREFIX) + len(PREFIX)
    return json.loads(text[start:text.rindex(';')])


def save(data):
    data['items'].sort(key=lambda x: x['date'], reverse=True)
    ist = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    data['updated'] = datetime.datetime.now(ist).replace(microsecond=0).isoformat()
    with open(FEED, 'w', encoding='utf-8') as f:
        f.write(HEADER + PREFIX + json.dumps(data, ensure_ascii=False, indent=1) + ';\n')


def norm(s):
    return re.sub(r'[^a-z0-9]', '', (s or '').lower())


def make_id(item):
    return item['date'] + '-' + norm(item['title'])[:40]


def check(item):
    errs = []
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', item.get('date', '')):
        errs.append('date must be YYYY-MM-DD')
    if item.get('category') not in CATS:
        errs.append('category must be CSEP, India or World')
    if not item.get('title') or len(item['title']) > 90:
        errs.append('title missing or over 90 characters')
    if not item.get('summary') or len(item['summary'].split()) > 60:
        errs.append('summary missing or over 60 words')
    words = set(re.findall(r"[a-z][a-z'-]*", (item.get('title', '') + ' ' + item.get('summary', '')).lower()))
    hits = [w for w in OPINION_WORDS if w in words]
    if hits:
        errs.append('opinion or hype words, rewrite as plain fact: ' + ', '.join(hits))
    if '"' in item.get('summary', '') or '\u201c' in item.get('summary', ''):
        errs.append('no quotes in the summary')
    stat = item.get('stat') or {}
    if not (isinstance(stat, dict) and 0 < len(stat.get('value', '')) <= 12 and 0 < len(stat.get('label', '')) <= 40):
        errs.append('stat needs value (max 12 chars) and label (max 40 chars)')
    if not item.get('source'):
        errs.append('source missing')
    url = item.get('url', '')
    if not (url.startswith('https://') or re.fullmatch(r'[a-z0-9-]+\.html', url)):
        errs.append('url must be https:// or a page of this site')
    img = item.get('image', '')
    if img and not (re.fullmatch(r'assets/[\w/.-]+', img) and os.path.exists(os.path.join(ROOT, img))):
        errs.append('image must be empty or an existing file under assets/')
    return errs


def main(argv):
    data = load()
    if argv[:1] == ['--remove']:
        ids = set(argv[1:])
        before = len(data['items'])
        data['items'] = [x for x in data['items'] if x['id'] not in ids]
        save(data)
        print('removed %d stories' % (before - len(data['items'])))
        return 0
    new = json.load(open(argv[0], encoding='utf-8'))
    urls = {x['url'] for x in data['items']}
    titles = {norm(x['title']) for x in data['items']}
    added, skipped, bad = [], [], []
    for item in new:
        stat = item.get('stat') if isinstance(item.get('stat'), dict) else {}
        item = {k: (item.get(k) or '').strip() for k in ['date', 'category', 'title', 'summary', 'source', 'url', 'image']}
        item['stat'] = {'value': str(stat.get('value', '')).strip(), 'label': str(stat.get('label', '')).strip()}
        errs = check(item)
        if errs:
            bad.append((item.get('title'), errs))
            continue
        if item['url'] in urls or norm(item['title']) in titles:
            skipped.append(item['title'])
            continue
        item = {'id': make_id(item), **item}
        data['items'].append(item)
        urls.add(item['url']); titles.add(norm(item['title']))
        added.append(item)
    data['items'].sort(key=lambda x: x['date'], reverse=True)
    dropped = data['items'][MAX_ITEMS:]
    data['items'] = data['items'][:MAX_ITEMS]
    save(data)
    print('ADDED %d' % len(added))
    for x in added:
        print('  + [%s] %s (%s) id=%s' % (x['category'], x['title'], x['source'], x['id']))
    print('SKIPPED (already in feed) %d' % len(skipped))
    for t in skipped:
        print('  = ' + t)
    print('REJECTED %d' % len(bad))
    for t, e in bad:
        print('  ! %s: %s' % (t, '; '.join(e)))
    if dropped:
        print('DROPPED (oldest, over %d) %d' % (MAX_ITEMS, len(dropped)))
    return 1 if bad and not added else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
