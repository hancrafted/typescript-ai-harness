export interface Block {
  body: string;
  comment: 'html' | 'hash';
  name?: string;
}

const marker = (block: Block, edge: 'begin' | 'end'): string => {
  const text = `harness:${edge}${block.name ? ` ${block.name}` : ''}`;
  return block.comment === 'html' ? `<!-- ${text} -->` : `# ${text}`;
};

/**
 * Put `block` into `existing` text. Only the text between the begin and end
 * markers is replaced; with no markers the block is appended. An unpaired
 * marker throws, because guessing the extent would risk user text.
 */
export function applyManagedBlock(existing: string | undefined, block: Block): string {
  const begin = marker(block, 'begin');
  const end = marker(block, 'end');
  const rendered = `${begin}\n${block.body.replace(/\n+$/, '')}\n${end}`;
  if (!existing?.trim()) return `${rendered}\n`;
  const from = existing.indexOf(begin);
  const to = existing.indexOf(end);
  if (from === -1 && to === -1) return `${existing.replace(/\n*$/, '\n\n')}${rendered}\n`;
  if (from === -1 || to < from) throw new Error(`managed block: unpaired "${begin}" / "${end}" markers`);
  return `${existing.slice(0, from)}${rendered}${existing.slice(to + end.length)}`;
}
