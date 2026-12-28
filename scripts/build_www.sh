#!/bin/sh
# Copy the app's files (everything a phone needs, nothing of the build tools) into www/ for the phone apps.
set -e
cd "$(dirname "$0")/.."
rm -rf www && mkdir www
cp -r app.js classify.js config.js style.css index.html manifest.webmanifest sw.js icon.svg icon-512.png apple-touch-icon.png vendor data www/
