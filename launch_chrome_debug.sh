#!/bin/bash

# Kill any existing Chrome processes with debugging port (optional)
# pkill -f "remote-debugging-port=9222"

# Determine OS and set the appropriate Chrome path
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    # Linux
    CHROME="google-chrome"
elif [[ "$OSTYPE" == "msys" || "$OSTYPE" == "win32" ]]; then
    # Windows with Git Bash or similar
    CHROME="chrome.exe"
else
    echo "Unsupported operating system: $OSTYPE"
    exit 1
fi

# Launch Chrome with debugging port enabled
echo "Launching Chrome with remote debugging on port 9222..."

if [[ "$OSTYPE" == "msys" || "$OSTYPE" == "win32" ]]; then
    # Windows
    start "$CHROME" --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-debug-profile"
else
    # macOS and Linux
    "$CHROME" --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-debug-profile" &
fi

echo "Chrome launched! Go to the website you want to scrape, then run the scraper script." 