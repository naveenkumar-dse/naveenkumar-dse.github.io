"""Offline checks for the public Scholar refresh."""
from datetime import date, timedelta
from html import escape
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import update

def example():
    rows = []
    for n, (key, paper) in enumerate(update.PAPERS.items()):
        url = f"/citations?user={update.USER}&amp;citation_for_view={update.USER}:{key}"
        title = escape(paper.get("scholar_title", paper["title"]))
        href = 'https://scholar.google.com/scholar?hl=en&amp;cites=111,222' if n else ''
        count = '5' if n else ''
        rows.append(f'<tr class="gsc_a_tr"><td><a class="gsc_a_at" href="{url}">{title}</a>'
                    f'<div class="gs_gray">{escape(paper["authors"])}</div></td>'
                    f'<td class="gsc_a_c"><a href="{href}">{count}</a></td></tr>')
    return ('<div id="gsc_prf_i"><div id="gsc_prf_in">Naveen Kumar</div>'
            'Delhi School of Economics Verified email at econdse.org</div>'
            '<table id="gsc_rsb_st"><tbody><tr><td>Citations</td><td>100</td></tr></tbody></table>'
            '<table>' + ''.join(reversed(rows)) + '</table>').encode()

class RefreshTests(unittest.TestCase):
    def test_matches_by_id_and_preserves_empty_cells(self):
        rows = update.parse_profile(example())
        first, second, *_ = update.PAPERS
        self.assertIsNone(rows[first])
        self.assertEqual(rows[second], {'count': 5, 'cites': '111,222'})

    def test_rejects_changed_identity_or_incomplete_pages(self):
        body = example()
        for before, after in [
            (b'Naveen Kumar', b'Another person'),
            (b'econdse.org', b'other.example'),
            (b'gsc_a_tr', b'missing'),
            (b'N Kumar', b'A Kumar'),
            (b'Beyond GDP', b'Unrelated paper'),
            (b'cites=111,222', b'cites=bad'),
            (b'scholar.google.com', b'invalid.example'),
            (b'>5</a>', b'>-2</a>'),
            (b'>5</a>', b'>200</a>'),
        ]:
            with self.subTest(case=before), self.assertRaises(ValueError):
                update.parse_profile(body.replace(before, after, 1))

    def test_new_count_and_failure_preserve_data(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'counts.js'
            rows = update.parse_profile(example())
            today = date.today()
            update.save(rows, today, path)
            first = next(iter(rows))
            rows[first] = {'count':1,'cites':'999'}
            update.save(rows, today+timedelta(days=1), path)
            good = path.read_text()
            saved = json.loads(good.removeprefix(update.PREFIX).strip().removesuffix(';'))
            self.assertEqual(saved['papers'][first]['count'], 1)
            with self.assertRaises(ValueError):
                update.save(rows, today, path)
            rows[first] = None
            with self.assertRaises(ValueError):
                update.save(rows, today+timedelta(days=2), path)
            self.assertEqual(path.read_text(), good)

    def test_public_access_and_blocks(self):
        rules = 'User-agent: *\nDisallow: /citations?\nAllow: /citations?user=\nDisallow: /citations?*cstart='
        self.assertTrue(update.permitted(rules))
        self.assertFalse(update.permitted(rules+'\nDisallow: /citations?user=dgh8XS4AAAAJ'))
        with patch.object(update, 'read_public', return_value=b'User-agent: *\nDisallow: /') as read:
            with self.assertRaises(ValueError):
                update.refresh()
            read.assert_called_once_with("https://scholar.google.com/robots.txt")

if __name__ == '__main__':
    unittest.main()
