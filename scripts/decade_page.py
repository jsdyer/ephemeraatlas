"""Build the 1890s browsing page from the same saved metadata as the explorer."""
from collections import Counter
from html import escape
import gzip
import json
from xml.etree import ElementTree as ET

EXAMPLES = (
    '1c2f7eb0-c531-012f-ce08-58d385a7bc34',
    '6d87e300-c602-012f-e633-58d385a7bc34',
    '1d3de1b0-c62e-012f-b6dc-58d385a7bc34',
)


def write_decade_page(stage, tool, on_coolcode):
    with gzip.open(stage / 'data/catalogue.json.gz', 'rt', encoding='utf-8') as file:
        catalogue = json.load(file)
    counts = Counter()
    examples = {}
    postcard_ranges = 0
    for raw in catalogue['records']:
        record = dict(zip(catalogue['columns'], raw))
        year = record['start']
        if year is None or not 1890 <= year <= 1899:
            continue
        counts[year] += 1
        if year == 1898 and record['end'] == 1931 and 'Postcards' in record['genres']:
            postcard_ranges += 1
        if record['id'] in EXAMPLES:
            examples[record['id']] = record

    rows = []
    for year in range(1890, 1900):
        rows.append(f'<tr><th scope="row"><a href="../#years={year}-{year}&amp;match=earliest">{year}</a></th>'
                    f'<td>{counts[year]:,}</td></tr>')
    items = []
    for identifier in EXAMPLES:
        if identifier not in examples:
            continue
        record = examples[identifier]
        years = str(record['start'])
        if record['end'] and record['end'] != record['start']:
            years += '–' + str(record['end'])
        name = escape(record['title'])
        kind = escape(', '.join(record['genres']))
        items.append(f'<li><a href="https://digitalcollections.nypl.org/items/{identifier}">{name}</a>'
                     f'<p>{kind} · Recorded years {years}</p></li>')
    sample_section = '<h2>Original records at NYPL</h2><ul>' + ''.join(items) + '</ul>' if items else ''
    edition = escape(catalogue['sourceEdition'])
    root_url = 'https://coolcode.ca' + tool['url']
    canonical = f'<link rel="canonical" href="{root_url}1890s/">' if on_coolcode else ''
    metrics = '<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script>' if on_coolcode else ''
    page = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>1890s menus, postcards and pamphlets by year · Ephemera Atlas</title>
<meta name="description" content="Browse {counts.total():,} NYPL items with earliest recorded dates from 1890 to 1899. Compare year counts and open original menus, postcards and pamphlets.">
{canonical}<link rel="stylesheet" href="../style.css">{metrics}</head>
<body><header><a href="https://coolcode.ca/" class="brand">CoolCode<span> / paper &amp; memory</span></a><a href="../">Ephemera Atlas</a></header>
<main class="decade-guide"><h1>Menus, postcards and pamphlets of the 1890s</h1>
<p>In this edition of Ephemera Atlas, {counts.total():,} items have an earliest recorded year between 1890 and 1899. Open a year below to browse its items, or <a href="../#years=1890-1899">search the full decade</a>.</p>
<p><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p>
<h2>Browse by earliest recorded year</h2><table><caption>Items in the selected NYPL archive</caption><thead><tr><th scope="col">Year</th><th scope="col">Items</th></tr></thead>
<tbody>{''.join(rows)}</tbody></table>
<h2>Reading the 1898 count</h2><p>Of the {counts[1898]:,} items under 1898, {postcard_ranges:,} are postcards whose recorded date range extends through 1931. This page counts each of them once, at the start of its range. The 1898 total cannot establish how many postcards were printed that year.</p>
{sample_section}<h2>Source and dates</h2><p>These counts come from the selected New York Public Library public-domain metadata snapshot dated {edition}. The year links use the earliest recorded year and exclude undated items. The full-decade search also includes items whose recorded ranges overlap the decade.</p>
<p><a href="https://github.com/NYPL-publicdomain/data-and-utilities">NYPL data and field definitions</a> · <a href="../#method">Collection scope and method</a></p></main></body></html>'''
    folder = stage / '1890s'
    folder.mkdir()
    (folder / 'index.html').write_text(page, encoding='utf-8')
    if on_coolcode:
        sitemap = ET.Element('urlset', xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
        for url in [root_url, root_url + '1890s/']:
            ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = url
        ET.ElementTree(sitemap).write(stage / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
