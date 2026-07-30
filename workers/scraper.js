// Subnote Web Scraper Worker
// Takes a 'url' in payload, scrapes content natively, and saves it as a new Markdown page.

console.log("Subnote Web Scraper starting execution...");

const payload = process.env.SUBNOTE_PAYLOAD ? JSON.parse(process.env.SUBNOTE_PAYLOAD) : {};
const targetUrl = payload.url || "https://example.com";

console.log("Target scraping URL:", targetUrl);

async function run() {
  try {
    // 1. Fetch HTML from target URL
    console.log("Fetching HTML content...");
    const res = await fetch(targetUrl);
    if (!res.ok) {
      throw new Error(`HTTP error! Status: ${res.status}`);
    }
    const html = await res.text();
    console.log(`Successfully fetched ${html.length} bytes of raw HTML.`);

    // 2. Simple regex-based HTML-to-Markdown parser (dependency-free)
    console.log("Parsing HTML to Markdown...");
    
    // Extract title
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : "Scraped Page - " + new Date().toLocaleDateString();
    
    let markdown = `# ${title}\n\n*Source URL: [${targetUrl}](${targetUrl})*\n*Scraped on: ${new Date().toLocaleString()}*\n\n---\n\n`;

    // Extract headers, paragraphs, and list items
    const elements = html.match(/<(h[1-3]|p|li)[^>]*>([\s\S]*?)<\/\2>/gi) || [];
    console.log(`Found ${elements.length} primary text elements.`);

    elements.forEach(element => {
      // Clean tags inside elements (e.g. <a>, <span>)
      const cleanText = element
        .replace(/<[^>]+>/g, '') // remove inner HTML tags
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();

      if (!cleanText) return;

      const tagMatch = element.match(/<([a-z0-9]+)/i);
      const tag = tagMatch ? tagMatch[1].toLowerCase() : '';

      if (tag === 'h1') {
        markdown += `## ${cleanText}\n\n`;
      } else if (tag === 'h2') {
        markdown += `### ${cleanText}\n\n`;
      } else if (tag === 'h3') {
        markdown += `#### ${cleanText}\n\n`;
      } else if (tag === 'p') {
        markdown += `${cleanText}\n\n`;
      } else if (tag === 'li') {
        markdown += `* ${cleanText}\n`;
      }
    });

    if (elements.length === 0) {
      markdown += `_No primary text content (h1, h2, h3, p, li) could be extracted from this page._\n\n`;
    }

    // 3. Create a new Page in Subnote via the API
    console.log("Submitting scraped page to Subnote backend...");
    const apiBase = process.env.SUBNOTE_API_URL || "http://localhost:4000/api/v1";
    const saveRes = await fetch(`${apiBase}/pages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title,
        content: markdown,
        parentId: "welcome-page" // Nested under the welcome guide
      })
    });

    if (!saveRes.ok) {
      throw new Error(`Failed to save page to Subnote API! Status: ${saveRes.status}`);
    }

    const savedPage = await saveRes.json();
    console.log("---");
    console.log(`✓ Scraper execution finished successfully!`);
    console.log(`Page created with ID: ${savedPage.id}`);
    console.log(`Title: ${savedPage.title}`);
  } catch (err) {
    console.error("✗ Scraper failed with error:", err.message);
    process.exit(1);
  }
}

await run();
