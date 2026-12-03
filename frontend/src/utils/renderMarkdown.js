const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPE_MAP[char]);
}

export function renderMarkdown(source = '') {
  const blocks = [];
  const withPlaceholders = escapeHtml(source).replace(
    /```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g,
    (_, code) => {
      const index = blocks.push(`<pre class="md-code"><code>${code.replace(/\n$/, '')}</code></pre>`) - 1;
      return `\u0000BLOCK${index}\u0000`;
    },
  );

  const inline = (text) => text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
    )
    .replace(/\u0000BLOCK(\d+)\u0000/g, (_, index) => blocks[Number(index)]);

  const output = [];
  let activeList = null;
  const closeList = () => {
    if (activeList) {
      output.push(`</${activeList}>`);
      activeList = null;
    }
  };

  for (const rawLine of withPlaceholders.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    if (/^\u0000BLOCK\d+\u0000$/.test(line)) {
      closeList();
      output.push(inline(line));
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = Math.min(heading[1].length + 2, 6);
      output.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }

    const bullet = line.match(/^[-*]\s+(.*)$/);
    if (bullet) {
      if (activeList !== 'ul') {
        closeList();
        output.push('<ul>');
        activeList = 'ul';
      }
      output.push(`<li>${inline(bullet[1])}</li>`);
      continue;
    }

    const ordered = line.match(/^\d+\.\s+(.*)$/);
    if (ordered) {
      if (activeList !== 'ol') {
        closeList();
        output.push('<ol>');
        activeList = 'ol';
      }
      output.push(`<li>${inline(ordered[1])}</li>`);
      continue;
    }

    const quote = line.match(/^&gt;\s+(.*)$/);
    if (quote) {
      closeList();
      output.push(`<blockquote>${inline(quote[1])}</blockquote>`);
      continue;
    }

    closeList();
    output.push(`<p>${inline(line)}</p>`);
  }

  closeList();
  return output.join('');
}
