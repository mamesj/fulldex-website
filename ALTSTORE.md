# AltStore and SideStore source (altstore.json)

altstore.json is the source AltStore and SideStore read from https://fulldex.co.uk/altstore.json.
It is edited by hand. This note is for the next iOS release and later.

## What AltStore compares

AltStore offers an update when the first entry of the app's versions array differs from the
installed app's version and build (CFBundleShortVersionString and CFBundleVersion in its
Info.plist), for the same bundle identifier. It does not use dates. So each entry's version
and buildVersion must be exactly what that release's IPA says, and a new release goes in as a
new first entry.

## Why 1.9.2 did not update

Up to 1.9.2 the iOS build wrote a fixed version 1.0 and build 1 into every IPA
(mamesj/fulldex, tools/ios/build_all.sh), and the source repeated 1.0 (1). The 1.9.2 entry
replaced the 1.8 entry and still said 1.0 (1), the same as the installed app, so AltStore saw
no update. That entry is accurate for the published 1.9.2 IPA and stays as it is.

## Adding the next release

The iOS build now sets the real version and build number (mamesj/fulldex,
tools/ios/bundle_version.py): version 1.9.3, build 10903, for example. Take the values from
the IPA that will be published:

    python3 tools/altstore_entry.py show path/to/pokemon-ds-wide-ios.ipa
    python3 tools/altstore_entry.py add path/to/pokemon-ds-wide-ios.ipa --release 1.9.3 --date 2026-12-20
    python3 tools/altstore_entry.py add path/to/pokemon-ds-wide-ios.ipa --release 1.9.3 --date 2026-12-20 --write
    python3 tools/altstore_entry.py check --ipa path/to/pokemon-ds-wide-ios.ipa

add puts the new entry first and keeps the older entries unchanged. It refuses an IPA that
still says 1.0 (1), an IPA whose version is not the release, and a different bundle
identifier. Keep bundleIdentifier io.github.mamesj.pokemonds.

Existing installs of 1.9.2 (and earlier) are 1.0 (1). The next entry, for example 1.9.3
(10903), differs from that, so AltStore and SideStore offer it as an update without a
manual reinstall.
