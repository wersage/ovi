import type { Project } from './content';
import { plainHeadingDocument, readHeadingDocument } from './rich-heading';

// Older projects stored the second heading line in a separate field.
// Combine it in the editable draft; saving persists the single heading.
export function unifyProjectHeadings(project: Project): Project {
  return {
    ...project,
    blocks: project.blocks.map(block => {
      if (!('title-second-line' in block.fields) && !('title-second-line-rich' in block.fields)) return block;
      const fields = { ...block.fields };
      const second = fields['title-second-line'];
      if (second) {
        const firstDocument =
          readHeadingDocument(fields['title-rich']) || plainHeadingDocument(fields['title'] || '');
        const secondDocument =
          readHeadingDocument(fields['title-second-line-rich']) || plainHeadingDocument(second);
        fields['title'] = (fields['title'] || '') + '\n' + second;
        fields['title-rich'] = JSON.stringify({
          type: 'doc',
          content: [...(firstDocument.content || []), ...(secondDocument.content || [])]
        });
      }
      delete fields['title-second-line'];
      delete fields['title-second-line-rich'];
      return { ...block, fields };
    })
  };
}
