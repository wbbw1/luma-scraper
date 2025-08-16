#!/bin/bash

# Check if Chrome is already running with debugging port
if ! nc -z localhost 9222 &>/dev/null; then
    echo "Chrome is not running with debugging port enabled."
    echo "Would you like to launch Chrome with debugging enabled? (y/n)"
    read -r response
    if [[ "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
        echo "Launching Chrome..."
        ./launch_chrome_debug.sh
        
        # Wait for Chrome to start
        echo "Waiting for Chrome to initialize..."
        sleep 5
        
        echo "Please navigate to the Luma page with the user list modal open."
        echo "Press Enter when you're ready to start scraping."
        read -r
    else
        echo "Please run ./launch_chrome_debug.sh first, then run this script again."
        exit 1
    fi
else
    echo "Chrome is running with debugging port enabled."
fi

# Check if dependencies are installed
if ! npm list puppeteer csv-writer >/dev/null 2>&1; then
    echo "Installing required dependencies..."
    npm install puppeteer csv-writer
fi

# Run the scraper
echo "Starting the Luma users scraper..."
node luma_users_scraper.js

echo "Script completed. Check the luma_users.csv file for results." 