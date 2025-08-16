const puppeteer = require('puppeteer');
const { createObjectCsvWriter } = require('csv-writer');
const fs = require('fs');
const readline = require('readline');

// Configuration
const config = {
  // Chrome DevTools Protocol endpoint (default debugging port)
  chromeDebuggingUrl: 'http://localhost:9222/json/version',
  // Output CSV file path
  outputCsvPath: 'luma_users.csv',
  // Timeout for page operations (in milliseconds)
  timeout: 30000,
  // Screenshot directory for debugging
  screenshotDir: './debug_screenshots'
};

// Create screenshot directory if it doesn't exist
if (!fs.existsSync(config.screenshotDir)) {
  fs.mkdirSync(config.screenshotDir, { recursive: true });
}

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Prompt function that returns a promise
function prompt(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
}

// Function to connect to existing Chrome debugging session
async function connectToChrome() {
  try {
    // Get the websocket endpoint from the Chrome debugging URL
    const response = await fetch(config.chromeDebuggingUrl);
    const data = await response.json();
    const browserWSEndpoint = data.webSocketDebuggerUrl;
    
    console.log(`Connecting to existing Chrome instance at: ${browserWSEndpoint}`);
    
    // Connect to the browser
    const browser = await puppeteer.connect({
      browserWSEndpoint,
      defaultViewport: null
    });
    
    return browser;
  } catch (error) {
    console.error('Failed to connect to Chrome debugging session:', error);
    console.log('\nMake sure Chrome is running with debugging flag:');
    console.log('MAC: /Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222');
    console.log('Windows: start chrome.exe --remote-debugging-port=9222');
    console.log('Linux: google-chrome --remote-debugging-port=9222');
    process.exit(1);
  }
}

// Function to scrape the list of users
async function scrapeUsersList(page) {
  try {
    console.log('Looking for user profiles...');
    
    // Wait for the user list to load
    await page.waitForSelector('body > div.lux-overlay.modal > div > div > div.jsx-a348e8d7fc64ad6b', { timeout: config.timeout })
      .catch(() => console.log('Selector timeout - will still try to extract users'));
    
    // Take a screenshot for debugging
    await page.screenshot({ path: `${config.screenshotDir}/user_list.png` });
    
    // Extract the list of users
    const users = await page.evaluate(() => {
      // Log the modal structure to console for debugging
      console.log('Modal structure:', document.querySelector('body > div.lux-overlay.modal > div > div > div.jsx-a348e8d7fc64ad6b')?.innerHTML);
      
      // Get all user divs with the flex-center class that contain user info
      const userElements = Array.from(document.querySelectorAll('body > div.lux-overlay.modal > div > div > div.jsx-a348e8d7fc64ad6b > div.flex-center.gap-2.spread'));
      
      console.log('Found user elements count:', userElements.length);
      
      // If the specific selector doesn't find users, try a more general approach
      if (userElements.length === 0) {
        console.log('Trying alternative selector...');
        // Try to find any div that contains a user profile link
        return Array.from(document.querySelectorAll('div.flex-center.gap-2.spread'))
          .filter(div => div.querySelector('a[href^="/user/"]'))
          .map(userDiv => {
            try {
              // Extract user information from each div
              const userLink = userDiv.querySelector('a');
              const profileUrl = userLink ? userLink.href : '';
              const username = profileUrl ? profileUrl.split('/user/')[1] : '';
              
              const nameElement = userDiv.querySelector('.name');
              const name = nameElement ? nameElement.textContent.trim() : '';
              
              const avatarImg = userDiv.querySelector('img.rounded');
              const avatarUrl = avatarImg ? avatarImg.src : '';
              
              // Get social links
              const socialLinksDiv = userDiv.querySelector('.social-links');
              const socialLinks = socialLinksDiv ? Array.from(socialLinksDiv.querySelectorAll('a')).map(link => link.href) : [];
              
              return {
                name,
                username,
                profileUrl,
                avatarUrl,
                socialLinks: socialLinks.join(', ')
              };
            } catch (err) {
              console.error('Error parsing user element:', err);
              return null;
            }
          }).filter(user => user && user.profileUrl);
      }
      
      return userElements.map(userDiv => {
        try {
          // Extract user information from each div
          const userLink = userDiv.querySelector('a');
          const profileUrl = userLink ? userLink.href : '';
          const username = profileUrl ? profileUrl.split('/user/')[1] : '';
          
          const nameElement = userDiv.querySelector('.name');
          const name = nameElement ? nameElement.textContent.trim() : '';
          
          const avatarImg = userDiv.querySelector('img.rounded');
          const avatarUrl = avatarImg ? avatarImg.src : '';
          
          // Get social links
          const socialLinksDiv = userDiv.querySelector('.social-links');
          const socialLinks = socialLinksDiv ? Array.from(socialLinksDiv.querySelectorAll('a')).map(link => link.href) : [];
          
          return {
            name,
            username,
            profileUrl,
            avatarUrl,
            socialLinks: socialLinks.join(', ')
          };
        } catch (err) {
          console.error('Error parsing user element:', err);
          return null;
        }
      }).filter(user => user && user.profileUrl); // Filter out any null or incomplete entries
    });
    
    console.log(`Found ${users.length} users in the list`);
    return users;
  } catch (error) {
    console.error('Error scraping users list:', error);
    return [];
  }
}

// Function to scrape a user profile page
async function scrapeUserProfile(page, user) {
  try {
    console.log(`Scraping profile for ${user.name} (${user.username})`);
    
    // Wait for profile content to load 
    await page.waitForSelector('div.jsx-519726513.flex-start.top-section', { timeout: config.timeout })
      .catch(() => console.log('Profile selector timeout - will still try to extract data'));
    
    // Take a screenshot for debugging
    await page.screenshot({ path: `${config.screenshotDir}/${user.username}_profile.png` });
    
    // Extract the profile data
    const profileData = await page.evaluate((baseUser) => {
      try {
        // Get the profile image
        const avatarImg = document.querySelector('div.jsx-519726513.flex-start.top-section img.rounded');
        const avatarUrl = avatarImg ? avatarImg.src : baseUser.avatarUrl || '';
        
        // Get the display name
        const nameElement = document.querySelector('div.jsx-519726513.flex-start.top-section h1');
        const name = nameElement ? nameElement.textContent.trim() : baseUser.name || '';
        
        // Get the username
        const usernameElement = document.querySelector('div.jsx-519726513.flex-start.top-section div.username');
        let username = usernameElement ? usernameElement.textContent.trim() : baseUser.username || '';
        // Remove @ from username if present
        username = username.startsWith('@') ? username.substring(1) : username;
        
        // Get the bio/description
        const bioElement = document.querySelector('div.jsx-519726513.flex-start.top-section div.text-secondary-alpha:not(.flex-center)');
        const bio = bioElement ? bioElement.textContent.trim() : '';
        
        // Get the join date
        const joinDateElement = document.querySelector('div.jsx-5be902badfbd7608.text-secondary-alpha.flex-center.gap-2.join-date div.jsx-5be902badfbd7608:not(.text-tertiary-alpha)');
        const joinDate = joinDateElement ? joinDateElement.textContent.trim() : '';
        
        // Get stats
        const statsElements = document.querySelectorAll('div.flex-center.gap-25 div.flex-center.spread.gap-1.nowrap');
        const stats = {};
        
        statsElements.forEach(statElement => {
          const valueElement = statElement.querySelector('span.fw-medium');
          const labelElement = statElement.querySelector('span.text-secondary-alpha');
          
          if (valueElement && labelElement) {
            const value = valueElement.textContent.trim();
            const label = labelElement.textContent.trim().toLowerCase();
            stats[label] = value;
          }
        });
        
        // Get social links
        const socialLinks = {};
        const socialLinksElements = document.querySelectorAll('div.jsx-9577fbf62c568ee1.social-links a');
        
        socialLinksElements.forEach(linkElement => {
          const href = linkElement.getAttribute('href');
          if (!href) return;
          
          // Determine the platform from the href
          let platform = '';
          if (href.includes('x.com') || href.includes('twitter.com')) {
            platform = 'twitter';
          } else if (href.includes('linkedin.com')) {
            platform = 'linkedin';
          } else if (href.includes('youtube.com')) {
            platform = 'youtube';
          } else if (href.includes('github.com')) {
            platform = 'github';
          } else if (href.includes('instagram.com')) {
            platform = 'instagram';
          } else {
            platform = 'other';
          }
          
          socialLinks[platform] = href;
        });
        
        return {
          name,
          username,
          bio,
          avatarUrl,
          joinDate,
          hostedCount: stats.hosted || '0',
          attendedCount: stats.attended || '0',
          togetherCount: stats.together || '0',
          twitterUrl: socialLinks.twitter || '',
          linkedinUrl: socialLinks.linkedin || '',
          youtubeUrl: socialLinks.youtube || '',
          githubUrl: socialLinks.github || '',
          instagramUrl: socialLinks.instagram || '',
          otherUrl: socialLinks.other || ''
        };
      } catch (err) {
        console.error('Error extracting profile data:', err);
        return {
          name: baseUser.name || '',
          username: baseUser.username || '',
          profileUrl: baseUser.profileUrl || '',
          avatarUrl: baseUser.avatarUrl || '',
          error: err.toString()
        };
      }
    }, user);
    
    // Add the profile URL to the data
    profileData.profileUrl = user.profileUrl;
    
    return profileData;
  } catch (error) {
    console.error(`Error scraping profile for ${user.name}:`, error);
    return {
      name: user.name || '',
      username: user.username || '',
      profileUrl: user.profileUrl || '',
      avatarUrl: user.avatarUrl || '',
      error: error.toString()
    };
  }
}

// Function to save data to CSV
async function saveToCSV(data) {
  if (!data || data.length === 0) {
    console.log('No data to save.');
    return;
  }
  
  const csvWriter = createObjectCsvWriter({
    path: config.outputCsvPath,
    header: Object.keys(data[0]).map(header => ({ id: header, title: header }))
  });
  
  await csvWriter.writeRecords(data);
  console.log(`Data saved: ${data.length} records to ${config.outputCsvPath}`);
}

// Main function
async function main() {
  let browser = null;
  
  try {
    // Connect to Chrome
    browser = await connectToChrome();
    
    // Get existing pages
    const pages = await browser.pages();
    
    // Filter out DevTools pages
    const contentPages = pages.filter(page => {
      const url = page.url();
      return !url.startsWith('devtools://') && !url.startsWith('chrome-devtools://');
    });
    
    if (contentPages.length === 0) {
      console.error('No content pages found. Please open Luma in a browser tab.');
      rl.close();
      return;
    }
    
    // Show available pages
    console.log("\nAvailable pages:");
    for (let i = 0; i < pages.length; i++) {
      const url = pages[i].url();
      const isDevTools = url.startsWith('devtools://') || url.startsWith('chrome-devtools://');
      console.log(`[${i}] ${url}${isDevTools ? ' (DevTools - not recommended)' : ''}`);
    }
    
    // Let user select a page
    const pageIndexStr = await prompt("\nEnter the number of the page to scrape (or press Enter for the first content page): ");
    
    let pageIndex = null;
    if (pageIndexStr.trim() !== '') {
      pageIndex = parseInt(pageIndexStr.trim(), 10);
      if (isNaN(pageIndex) || pageIndex < 0 || pageIndex >= pages.length) {
        console.error('Invalid page number. Using the first content page.');
        pageIndex = null;
      }
    }
    
    // If no valid page index was provided, use the first content page
    let page;
    if (pageIndex !== null) {
      page = pages[pageIndex];
      // Warn if selected page is DevTools
      const url = page.url();
      if (url.startsWith('devtools://') || url.startsWith('chrome-devtools://')) {
        console.warn('\nWARNING: You selected a DevTools page. This is likely not what you want.');
        const confirmStr = await prompt('Continue anyway? (y/n): ');
        if (confirmStr.toLowerCase() !== 'y' && confirmStr.toLowerCase() !== 'yes') {
          console.log('Using first content page instead.');
          page = contentPages[0];
        }
      }
    } else {
      page = contentPages[0];
    }
    
    const currentUrl = await page.url();
    console.log(`\nUsing page: ${currentUrl}`);
    
    // Enable console logs from browser
    page.on('console', msg => console.log('Browser console:', msg.text()));
    
    // Scrape the list of users
    console.log('\nScraping users list...');
    const users = await scrapeUsersList(page);
    
    if (users.length === 0) {
      console.log('No users found. Make sure you are on the correct page with the user list modal open.');
      rl.close();
      return;
    }
    
    // Display found users for debugging
    console.log("\nList of users found:");
    users.forEach((user, index) => {
      console.log(`[${index + 1}] ${user.name} (${user.username}) - ${user.profileUrl}`);
    });
    
    // Ask if the user wants to start from a specific user index
    const startIndexStr = await prompt(`\nFound ${users.length} users. Start from which position? (1-${users.length}, or press Enter to start from beginning): `);
    
    let startIndex = 0;
    if (startIndexStr.trim() !== '') {
      startIndex = parseInt(startIndexStr.trim(), 10) - 1; // Convert from 1-based to 0-based index
      if (isNaN(startIndex) || startIndex < 0 || startIndex >= users.length) {
        console.error('Invalid start position. Starting from the beginning.');
        startIndex = 0;
      }
    }
    
    // Check for existing data
    if (fs.existsSync(config.outputCsvPath)) {
      console.log(`Existing data file found (${config.outputCsvPath}). Do you want to append to it? (y/n): `);
      const appendResponse = await prompt('');
      
      if (appendResponse.toLowerCase() !== 'y' && appendResponse.toLowerCase() !== 'yes') {
        // Back up the existing file
        const backupPath = `${config.outputCsvPath}.backup.${Date.now()}.csv`;
        fs.renameSync(config.outputCsvPath, backupPath);
        console.log(`Existing file backed up to ${backupPath}`);
      }
    }
    
    // Initialize array to store user data
    const userData = [];
    
    // Process each user
    for (let i = startIndex; i < users.length; i++) {
      const user = users[i];
      console.log(`\nProcessing user ${i+1}/${users.length}: ${user.name} (${user.username})`);
      
      try {
        // Open user profile in a new tab
        const newPage = await browser.newPage();
        
        // Navigate to the user's profile page in the new tab
        await newPage.goto(user.profileUrl, { waitUntil: 'domcontentloaded', timeout: config.timeout });
        
        // Scrape the user's profile in the new tab
        const profileData = await scrapeUserProfile(newPage, user);
        
        // Add the user data to our collection
        userData.push(profileData);
        
        // Save progress after each user
        await saveToCSV(userData);
        
        // Close the tab when done
        await newPage.close();
        
      } catch (error) {
        console.error(`Error processing user ${user.name}:`, error);
      }
    }
    
    console.log(`\nScraping complete! Total users collected: ${userData.length}`);
    console.log(`Data saved to ${config.outputCsvPath}`);
    
  } catch (error) {
    console.error('Error in scraping process:', error);
  } finally {
    if (browser) {
      await browser.disconnect();
      console.log('Disconnected from Chrome.');
    }
    rl.close();
  }
}

// Run the main function
main().catch(console.error); 