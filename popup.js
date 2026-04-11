// This function is injected into the Gemini page to extract the chat content.
function extractChatContent() {
  // Use the definitive selectors confirmed from the user's provided HTML.
  const turnSelector = 'user-query, model-response';
  const turns = document.querySelectorAll(turnSelector);

  if (turns.length === 0) {
    return null; // Return null if no chat content is found.
  }

  let markdown = `# Gemini Chat Export\n\n`;
  let chatTitle = (document.title || "Untitled_Chat").replace(/[\r\n]/g, '');
  
  // Remove " - Google Gemini" or similar suffix from title
  chatTitle = chatTitle.replace(/\s*-\s*Google\s*Gemini\s*$/i, '');
  
  markdown += `**Title:** ${chatTitle}\n`;
  markdown += `**Exported on:** ${new Date().toLocaleString()}\n\n---\n\n`;

  turns.forEach((turn) => {
    if (turn.tagName.toLowerCase() === 'user-query') {
      const userTextEl = turn.querySelector('.query-text');
      if (userTextEl) {
        markdown += `## User\n\n${userTextEl.innerText.trim()}\n\n`;
      }
    } else if (turn.tagName.toLowerCase() === 'model-response') {
      const modelContentEl = turn.querySelector('message-content');
      if (modelContentEl) {
        // Simple but effective HTML to Markdown conversion
        let html = modelContentEl.innerHTML;
        
        // Use a temporary div to help parse and clean the HTML
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;
        
        // Remove unwanted UI elements
        tempDiv.querySelectorAll('.tool-code-correction, .response-tool, .fact-check-container, .response-container-header, .response-footer').forEach(el => el.remove());
        
        // Convert elements to Markdown representation
        // This process is simplified. A library like Turndown would be more robust
        // but this avoids needing to inject a large library.
        let md = tempDiv.innerHTML;
        md = md.replace(/<p data-path-to-node="[^ vital]*">/g, '\n').replace(/<\/p>/g, '');
        md = md.replace(/<b>/g, '**').replace(/<\/b>/g, '**');
        md = md.replace(/<strong>/g, '**').replace(/<\/strong>/g, '**');
        md = md.replace(/<i>/g, '*').replace(/<\/i>/g, '*');
        md = md.replace(/<em>/g, '*').replace(/<\/em>/g, '*');
        md = md.replace(/<pre.*?><code.*?>(.*?)<\/code><\/pre>/gs, '\n```\n$1\n```\n');
        md = md.replace(/<ul>/g, '').replace(/<\/ul>/g, '');
        md = md.replace(/<ol>/g, '').replace(/<\/ol>/g, '');
        md = md.replace(/<li>/g, '* ').replace(/<\/li>/g, '\n');
        md = md.replace(/<hr data-path-to-node="[^ vital]*">/g, '\n\n---\n\n');
        md = md.replace(/<a href="([^ vital]*)">([^<]+)<\/a>/g, '[$2]($1)');
        
        // Strip any remaining HTML tags
        tempDiv.innerHTML = md;
        const cleanedText = tempDiv.innerText || tempDiv.textContent || '';
        
        markdown += `### Gemini\n\n${cleanedText.trim()}\n\n---\n\n`;
      }
    }
  });

  return { markdown, chatTitle };
}


// Function to trigger the download
function downloadMarkdown(content, chatTitle) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  const hours = String(today.getHours()).padStart(2, '0');
  const minutes = String(today.getMinutes()).padStart(2, '0');

  // Clean the title for use in filename
  let safeTitle = chatTitle
    .trim()
    .replace(/[\r\n\t]/g, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/[^\x20-\x7E\u0080-\uFFFF]/g, '');

  // If title doesn't start with alphanumeric, prepend '1'
  if (!/^[a-zA-Z0-9]/.test(safeTitle)) {
    safeTitle = '1' + safeTitle;
  }

  a.download = `GeminiChat_${safeTitle}_${year}-${month}-${day}_${hours}${minutes}.md`;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  // Close the popup window after the download is initiated.
  window.close();
}


// Main logic executed when the popup is opened.
document.getElementById('exportButton').addEventListener('click', () => {
  // Check if we are on a Gemini page.
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    if (!activeTab.url || !activeTab.url.startsWith("https://gemini.google.com/")) {
      alert("この拡張機能は、Gemini のチャットページでのみ動作します。");
      return;
    }

    // Execute the script on the current tab.
    chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      function: extractChatContent,
    }, (injectionResults) => {
      // Check for errors
      if (chrome.runtime.lastError) {
        console.error(chrome.runtime.lastError.message);
        alert("エクスポートに失敗しました。詳細は拡張機能のコンソールを確認してください。");
        return;
      }
      
      // Get the result from the injected script
      const result = injectionResults[0].result;

      if (result && result.markdown) {
        downloadMarkdown(result.markdown, result.chatTitle);
      } else {
        alert("チャット内容を取得できませんでした。ページに表示されている内容が少ないか、GeminiのUIが変更された可能性があります。");
      }
    });
  });
});
