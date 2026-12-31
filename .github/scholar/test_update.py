"""Offline checks for the public Scholar refresh."""
from contextlib import redirect_stdout
from datetime import date, timedelta
from html import escape
from io import StringIO
import json
import os
from pathlib import Path
from subprocess import CompletedProcess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import update
import publish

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
    def test_only_changed_verified_counts_reach_the_publisher(self):
        with TemporaryDirectory() as tmp, redirect_stdout(StringIO()):
            path = Path(tmp)/'scholar-counts.js'
            published = Path(tmp)/'previous.js'
            output = Path(tmp)/'output'
            initial = update.parse_profile(example())
            update.save(initial, date.today()-timedelta(days=1), path)
            published.write_bytes(path.read_bytes())
            for first_check in (True, False):
                with patch.dict(os.environ, {'GITHUB_OUTPUT': str(output), 'GITHUB_STEP_SUMMARY': ''}), \
                        patch.object(update, 'read_public', side_effect=[
                            b'User-agent: *\nAllow: /citations?user=', example().replace(b'>5</a>', b'>6</a>')]):
                    output.write_text('')
                    self.assertEqual(update.run(path), 'verified')
                    values = dict(line.split('=', 1) for line in output.read_text().splitlines())
                    self.assertEqual('snapshot' in values, first_check)
                    if first_check:
                        publish.prepare(values['snapshot'], published)
                        self.assertEqual(published.read_bytes(), path.read_bytes())

    def test_publish_rejects_stale_or_unexpected_data(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'scholar-counts.js'
            today = update.datetime.now(update.IST).date()
            update.save(update.parse_profile(example()), today, path)
            before = path.read_bytes()
            data = json.loads(path.read_text().removeprefix(update.PREFIX).strip().removesuffix(';'))
            key = next(k for k, v in data['papers'].items() if v)
            for delta in [
                {'date': str(today-timedelta(days=1))},
                {'date': str(today+timedelta(days=1))},
                {'papers': {**data['papers'], key: None}},
                {'papers': {**data['papers'], 'unrecognised': None}},
                {'papers': {**data['papers'], key: {'count': 6, 'cites': 'abc'}}},
                {'papers': {**data['papers'], key: {'count': True, 'cites': '111'}}},
                {'papers': {**data['papers'], key: {'count': 6, 'cites': '111', 'url': 'bad'}}},
                {'unexpected': True}
            ]:
                with self.subTest(fields=delta.keys()), self.assertRaises(ValueError):
                    publish.prepare(json.dumps({**data, **delta}), path)
                self.assertEqual(path.read_bytes(), before)

    def test_blocked_requests_retain_counts_and_date(self):
        allowed = b'User-agent: *\nAllow: /citations?user=\n200'
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'counts.js'
            output, summary = Path(tmp)/'output', Path(tmp)/'summary'
            yesterday = date.today() - timedelta(days=1)
            update.save(update.parse_profile(example()), yesterday, path)
            original = path.read_bytes()
            for status in (403, 429, 503, 200):
                result = b'<form id="captcha-form"></form>\n' + str(status).encode()
                with self.subTest(code=status), patch.dict(os.environ, {
                    'GITHUB_OUTPUT': str(output), 'GITHUB_STEP_SUMMARY': str(summary)
                }), patch.object(update.subprocess, 'run', side_effect=[
                    CompletedProcess([], 0, allowed), CompletedProcess([], 0, result)
                ]) as request, redirect_stdout(StringIO()) as log:
                    output.write_text('')
                    summary.write_text('')
                    self.assertEqual(update.run(path), 'retained')
                    self.assertEqual(request.call_count, 2)
                    self.assertIn('::warning', log.getvalue())
                    self.assertIn(str(yesterday), summary.read_text())
                    self.assertIn('No counts were refreshed', summary.read_text())
                    self.assertEqual(output.read_text(), 'status=retained\n')
                    self.assertEqual(path.read_bytes(), original)

    def test_recovery_verifies_the_new_count(self):
        with TemporaryDirectory() as tmp, patch.dict(os.environ, {
                'GITHUB_OUTPUT': '', 'GITHUB_STEP_SUMMARY': ''
        }), patch.object(update.subprocess, 'run', side_effect=[
            CompletedProcess([], 0, b'User-agent: *\nAllow: /citations?user=\n200'),
            CompletedProcess([], 0, example().replace(b'>5</a>', b'>6</a>') + b'\n200')
        ]), redirect_stdout(StringIO()):
            path = Path(tmp)/'counts.js'
            update.save(update.parse_profile(example()), date.today()-timedelta(days=1), path)
            self.assertEqual(update.run(path), 'verified')
            checked, rows = update.read_snapshot(path)
            self.assertEqual(checked, update.datetime.now(update.IST).date())
            self.assertTrue(all(r['count'] == 6 for r in rows.values() if r))

    def test_bad_snapshot_and_wrong_author_still_fail(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'counts.js'
            update.save(update.parse_profile(example()), date.today(), path)
            original = path.read_text()
            with patch.object(update, 'read_public', side_effect=[
                b'User-agent: *\nAllow: /citations?user=', example().replace(b'Naveen Kumar', b'Wrong Name')
            ]), self.assertRaises(ValueError):
                update.run(path)
            self.assertEqual(path.read_text(), original)
            path.write_text(original.replace('"count": 5', '"count": -1'))
            with patch.object(update, 'read_public', side_effect=update.Unavailable("HTTP 403")), self.assertRaises(ValueError):
                update.run(path)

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
