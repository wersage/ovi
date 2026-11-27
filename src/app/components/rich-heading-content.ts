import { Component, computed, input } from '@angular/core';
import { headingLines, plainHeadingDocument, readHeadingDocument } from '../rich-heading';

@Component({
  selector: 'rich-heading-content',
  templateUrl: './rich-heading-content.html',
  styles: `
    :host {
      display: contents;
    }
    .rich-line {
      display: block;
      min-height: 1em;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .rich-line--list {
      position: relative;
      padding-left: 1.25em;
    }
    .rich-marker {
      position: absolute;
      left: 0;
    }
    .rich-bold {
      font-weight: 700;
    }
    .rich-italic {
      font-style: italic;
    }
    .rich-underline {
      text-decoration-line: underline;
    }
    .rich-strike {
      text-decoration-line: line-through;
    }
    .rich-underline.rich-strike {
      text-decoration-line: underline line-through;
    }
    a {
      text-decoration: none;
      text-underline-offset: 0.12em;
    }
  `
})
export class RichHeadingContent {
  readonly text = input('');
  readonly document = input('');
  readonly secondLine = input('', { alias: 'second-line' });
  readonly secondDocument = input('', { alias: 'second-document' });
  readonly lines = computed(() => [
    ...headingLines(readHeadingDocument(this.document()) || plainHeadingDocument(this.text())),
    ...(this.secondLine()
      ? headingLines(readHeadingDocument(this.secondDocument()) || plainHeadingDocument(this.secondLine()))
      : [])
  ]);
}
