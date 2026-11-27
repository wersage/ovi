import { Component, input, computed } from '@angular/core';
import { ProjectHeading } from './project-heading';
import { RichHeadingContent } from './rich-heading-content';
@Component({
  selector: 'project-note-card',
  imports: [ProjectHeading, RichHeadingContent],
  templateUrl: './project-note-card.html'
})
export class ProjectNoteCard {
  readonly text = input('', { alias: 'text' });
  readonly textRich = input('', { alias: 'text-rich' });
  readonly textStyle = input('', { alias: 'text-style' });
  readonly isHeading = computed(() => ['h1', 'h2', 'h3'].includes(this.textStyle()));
  readonly cardClass = input('', { alias: 'card-class' });
  readonly width = input('', { alias: 'width' });
  readonly background = input('', { alias: 'background' });
  readonly color = input('', { alias: 'color' });
  readonly padding = input('', { alias: 'padding' });
  readonly radius = input('', { alias: 'radius' });
}
