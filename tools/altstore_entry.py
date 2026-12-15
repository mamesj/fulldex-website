#!/usr/bin/env python3
"""AltStore / SideStore source entries for FullDex (altstore.json).

altstore.json is edited by hand; there is no generator. Up to 1.9.2 its single entry said
version "1.0", buildVersion "1", because that is what the iOS app's Info.plist said: the build
wrote those two values into every release (mamesj/fulldex tools/ios/build_all.sh). AltStore
offers an update when the first entry of the versions array differs from the installed app,
so replacing that entry with a new download that still said 1.0 (1) never looked like an update.

From the next iOS release on, the app carries its real version (CFBundleShortVersionString,
e.g. 1.9.3) and a build number from it (CFBundleVersion, 1.9.3 is 10903). The source entry
must repeat exactly those values. This script reads them from the built .ipa itself.

  altstore_entry.py show IPA
      Prints the IPA's version, buildVersion, bundleIdentifier and size.

  altstore_entry.py add IPA --release X.Y.Z --date YYYY-MM-DD [--url URL] [--feed altstore.json]
                    [--write]
      Makes the entry for a new release from the IPA and puts it first in the app's versions
      array, keeping every existing entry as it is. Without --write it only prints the result.
      --url defaults to the GitHub release download for vX.Y.Z. It refuses when:
        - the IPA's bundle identifier is not the feed's bundleIdentifier
        - the IPA still says 1.0 (1), or its version is not --release
        - the IPA's version and buildVersion are already in the feed

  altstore_entry.py check [FEED] [--ipa IPA]
      Checks the feed: bundle identifier, required keys in every entry, no two entries with
      the same version and buildVersion, and that no entry after the first repeats the old
      fixed 1.0 (1) unless it is the 1.9.2 entry (download from the v1.9.2 release, which really
      is 1.0 (1)). With --ipa, the
      first entry must match that IPA's version, buildVersion and size.
"""
import argparse
import datetime
import json
import os
import plistlib
import re
import sys
import zipfile

BUNDLE_ID = 'io.github.mamesj.pokemonds'
FEED = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'altstore.json')
OLD_FIXED = ('1.0', '1')
REQUIRED = ('version', 'date', 'downloadURL', 'size')


class Problem(Exception):
    pass


def ipa_info(path):
    try:
        with zipfile.ZipFile(path) as z:
            names = [n for n in z.namelist() if re.match(r'^Payload/[^/]+\.app/Info\.plist$', n)]
            if len(names) != 1:
                raise Problem('%s: expected one Payload/*.app/Info.plist, found %d' % (path, len(names)))
            info = plistlib.loads(z.read(names[0]))
    except (OSError, zipfile.BadZipFile, plistlib.InvalidFileException) as e:
        raise Problem('%s: cannot read the IPA: %s' % (path, e))
    return {
        'version': str(info.get('CFBundleShortVersionString', '')),
        'buildVersion': str(info.get('CFBundleVersion', '')),
        'bundleIdentifier': str(info.get('CFBundleIdentifier', '')),
        'size': os.path.getsize(path),
    }


def load_feed(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def fulldex_app(feed):
    apps = [a for a in feed.get('apps', []) if a.get('bundleIdentifier') == BUNDLE_ID]
    if len(apps) != 1:
        raise Problem('expected one app with bundleIdentifier %s, found %d' % (BUNDLE_ID, len(apps)))
    return apps[0]


def pair(entry):
    return (str(entry.get('version', '')), str(entry.get('buildVersion', '')))


def same_version(a, b):
    def parts(v):
        return tuple(int(x) for x in v.split('.')) if re.match(r'^\d+(\.\d+)*$', v) else None
    pa, pb = parts(a), parts(b)
    if pa is None or pb is None:
        return a == b
    n = max(len(pa), len(pb))
    return pa + (0,) * (n - len(pa)) == pb + (0,) * (n - len(pb))


def cmd_show(args):
    info = ipa_info(args.ipa)
    for k in ('version', 'buildVersion', 'bundleIdentifier', 'size'):
        print('%s=%s' % (k, info[k]))
    return 0


def cmd_add(args):
    feed_path = args.feed or FEED
    feed = load_feed(feed_path)
    app = fulldex_app(feed)
    info = ipa_info(args.ipa)
    if info['bundleIdentifier'] != app.get('bundleIdentifier'):
        raise Problem('the IPA is %s but the feed is %s' % (info['bundleIdentifier'], app.get('bundleIdentifier')))
    if (info['version'], info['buildVersion']) == OLD_FIXED:
        raise Problem('the IPA says 1.0 (1), the fixed values of 1.9.2 and earlier: build it with the '
                      'iOS version fix (mamesj/fulldex tools/ios/bundle_version.py) before adding it')
    if not same_version(info['version'], args.release):
        raise Problem('the IPA says version %s, not the release %s' % (info['version'], args.release))
    try:
        datetime.date.fromisoformat(args.date)
    except ValueError:
        raise Problem('--date must be YYYY-MM-DD')
    versions = app.setdefault('versions', [])
    if any(pair(v) == (info['version'], info['buildVersion']) for v in versions):
        raise Problem('%s (%s) is already in the feed' % (info['version'], info['buildVersion']))
    url = args.url or ('https://github.com/mamesj/fulldex/releases/download/v%s/pokemon-ds-wide-ios.ipa' % args.release)
    entry = {
        'version': info['version'],
        'buildVersion': info['buildVersion'],
        'date': args.date,
        'localizedDescription': 'FullDex %s. What changed: https://fulldex.co.uk/releases/%s/' % (args.release, args.release),
        'downloadURL': url,
        'size': info['size'],
        'minOSVersion': '14.0',
    }
    before = json.dumps(versions, sort_keys=True)
    versions.insert(0, entry)
    assert json.dumps(versions[1:], sort_keys=True) == before
    text = json.dumps(feed, indent=2, ensure_ascii=False) + '\n'
    if args.write:
        with open(feed_path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
        print('wrote %s: %s (%s) first, %d older entries kept' % (feed_path, entry['version'], entry['buildVersion'], len(versions) - 1))
    else:
        sys.stdout.write(text)
        print('(not written: add --write)', file=sys.stderr)
    return 0


def cmd_check(args):
    feed_path = args.feed or FEED
    feed = load_feed(feed_path)
    problems = []
    ids = [a.get('bundleIdentifier') for a in feed.get('apps', [])]
    if BUNDLE_ID not in ids:
        problems.append('no app with bundleIdentifier %s (the iOS app is %s)' % (BUNDLE_ID, BUNDLE_ID))
    app = fulldex_app(feed)
    versions = app.get('versions', [])
    if not versions:
        problems.append('the app has no versions')
    seen = {}
    for i, v in enumerate(versions):
        for k in REQUIRED:
            if k not in v:
                problems.append('versions[%d] has no %s' % (i, k))
        if 'buildVersion' not in v:
            problems.append('versions[%d] has no buildVersion' % i)
        p = pair(v)
        if p in seen:
            problems.append('versions[%d] repeats versions[%d]: %s (%s)' % (i, seen[p], p[0], p[1]))
        seen.setdefault(p, i)
        if i > 0 and p == OLD_FIXED and '/v1.9.2/' not in str(v.get('downloadURL', '')):
            problems.append('versions[%d] is 1.0 (1): only the published 1.9.2 IPA is 1.0 (1)' % i)
        if not isinstance(v.get('size'), int):
            problems.append('versions[%d] size is not a whole number of bytes' % i)
    if versions and pair(versions[0]) == OLD_FIXED:
        print('note: the first entry is 1.0 (1), the published 1.9.2 IPA. Installs of it are 1.0 (1) too, '
              'so they get the next entry as an update once it differs from 1.0 (1).')
    if args.ipa and versions:
        info = ipa_info(args.ipa)
        first = versions[0]
        if str(first.get('version')) != info['version']:
            problems.append('versions[0] version is %s, the IPA is %s' % (first.get('version'), info['version']))
        if str(first.get('buildVersion', '')) != info['buildVersion']:
            problems.append('versions[0] buildVersion is %s, the IPA is %s' % (first.get('buildVersion'), info['buildVersion']))
        if first.get('size') != info['size']:
            problems.append('versions[0] size is %s, the IPA is %d bytes' % (first.get('size'), info['size']))
        if info['bundleIdentifier'] != app.get('bundleIdentifier'):
            problems.append('the IPA is %s, the feed is %s' % (info['bundleIdentifier'], app.get('bundleIdentifier')))
    for p in problems:
        print('FAILED: %s' % p, file=sys.stderr)
    if not problems:
        print('ok: %s (%d versions, first %s (%s))' % (os.path.basename(feed_path), len(versions),
                                                    *pair(versions[0])))
    return 1 if problems else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('show')
    s.add_argument('ipa')
    a = sub.add_parser('add')
    a.add_argument('ipa')
    a.add_argument('--release', required=True)
    a.add_argument('--date', required=True)
    a.add_argument('--url')
    a.add_argument('--feed')
    a.add_argument('--write', action='store_true')
    c = sub.add_parser('check')
    c.add_argument('feed', nargs='?')
    c.add_argument('--ipa')
    args = ap.parse_args(argv)
    try:
        return {'show': cmd_show, 'add': cmd_add, 'check': cmd_check}[args.cmd](args)
    except Problem as e:
        print('FAILED: %s' % e, file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
