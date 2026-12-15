"""tools/altstore_entry.py: AltStore source entries from the built IPA."""
import contextlib
import io
import json
import os
import plistlib
import shutil
import sys
import tempfile
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import altstore_entry as ae  # noqa: E402


def make_ipa(path, version, build, bundle_id=ae.BUNDLE_ID):
    info = plistlib.dumps({'CFBundleShortVersionString': version, 'CFBundleVersion': build,
                           'CFBundleIdentifier': bundle_id})
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr('Payload/Pokemon Fulldex.app/Info.plist', info)
        z.writestr('Payload/Pokemon Fulldex.app/pokemon-ds-wide', b'x' * 100)


class Altstore(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.feed = os.path.join(self.tmp, 'altstore.json')
        shutil.copy(os.path.join(ROOT, 'altstore.json'), self.feed)
        self.original = ae.load_feed(self.feed)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def run_main(self, *argv):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = ae.main(list(argv))
        return code, out.getvalue(), err.getvalue()

    def test_live_feed_is_unchanged_and_checks(self):
        code, out, err = self.run_main('check', self.feed)
        self.assertEqual(code, 0, err)
        self.assertEqual(ae.load_feed(self.feed), self.original)
        app = ae.fulldex_app(self.original)
        self.assertEqual(app['bundleIdentifier'], 'io.github.mamesj.pokemonds')

    def test_add_puts_new_release_first_and_keeps_old_entries(self):
        ipa = os.path.join(self.tmp, 'new.ipa')
        make_ipa(ipa, '1.9.3', '10903')
        code, out, err = self.run_main('add', ipa, '--release', '1.9.3', '--date', '2026-12-20',
                                       '--feed', self.feed, '--write')
        self.assertEqual(code, 0, err)
        new = ae.load_feed(self.feed)
        versions = ae.fulldex_app(new)['versions']
        self.assertEqual(versions[0]['version'], '1.9.3')
        self.assertEqual(versions[0]['buildVersion'], '10903')
        self.assertEqual(versions[0]['size'], os.path.getsize(ipa))
        self.assertEqual(versions[0]['downloadURL'],
                         'https://github.com/mamesj/fulldex/releases/download/v1.9.3/pokemon-ds-wide-ios.ipa')
        self.assertEqual(versions[1:], ae.fulldex_app(self.original)['versions'])
        old_app = dict(ae.fulldex_app(self.original))
        new_app = dict(ae.fulldex_app(new))
        old_app.pop('versions')
        new_app.pop('versions')
        self.assertEqual(old_app, new_app)
        self.assertEqual(self.run_main('check', self.feed, '--ipa', ipa)[0], 0)

    def test_dry_run_writes_nothing(self):
        ipa = os.path.join(self.tmp, 'new.ipa')
        make_ipa(ipa, '2.0', '20000')
        code, out, err = self.run_main('add', ipa, '--release', '2.0.0', '--date', '2027-01-01', '--feed', self.feed)
        self.assertEqual(code, 0, err)
        self.assertEqual(json.loads(out)['apps'][0]['versions'][0]['buildVersion'], '20000')
        self.assertEqual(ae.load_feed(self.feed), self.original)

    def test_refuses_old_fixed_version(self):
        ipa = os.path.join(self.tmp, 'old.ipa')
        make_ipa(ipa, '1.0', '1')
        code, out, err = self.run_main('add', ipa, '--release', '1.9.3', '--date', '2026-12-20',
                                       '--feed', self.feed, '--write')
        self.assertEqual(code, 1)
        self.assertIn('1.0 (1)', err)
        self.assertEqual(ae.load_feed(self.feed), self.original)

    def test_refuses_wrong_release_or_bundle_id(self):
        ipa = os.path.join(self.tmp, 'a.ipa')
        make_ipa(ipa, '1.9.3', '10903')
        self.assertEqual(self.run_main('add', ipa, '--release', '1.9.4', '--date', '2026-12-20', '--feed', self.feed)[0], 1)
        make_ipa(ipa, '1.9.3', '10903', 'com.example.other')
        self.assertEqual(self.run_main('add', ipa, '--release', '1.9.3', '--date', '2026-12-20', '--feed', self.feed)[0], 1)
        self.assertEqual(ae.load_feed(self.feed), self.original)

    def test_check_catches_mismatch_with_ipa(self):
        ipa = os.path.join(self.tmp, 'new.ipa')
        make_ipa(ipa, '1.9.3', '10903')
        self.assertEqual(self.run_main('add', ipa, '--release', '1.9.3', '--date', '2026-12-20',
                                       '--feed', self.feed, '--write')[0], 0)
        feed = ae.load_feed(self.feed)
        ae.fulldex_app(feed)['versions'][0]['buildVersion'] = '1'
        with open(self.feed, 'w') as f:
            json.dump(feed, f)
        code, out, err = self.run_main('check', self.feed, '--ipa', ipa)
        self.assertEqual(code, 1)
        self.assertIn('buildVersion', err)

    def test_check_catches_repeated_entry(self):
        feed = ae.load_feed(self.feed)
        versions = ae.fulldex_app(feed)['versions']
        versions.insert(0, dict(versions[0]))
        with open(self.feed, 'w') as f:
            json.dump(feed, f)
        self.assertEqual(self.run_main('check', self.feed)[0], 1)


if __name__ == '__main__':
    unittest.main()
