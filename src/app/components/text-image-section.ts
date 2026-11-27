import { InternalDivider, InternalColumns } from './internal-divider';
import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, computed, input } from '@angular/core';
import { ProjectHeading } from './project-heading';
import { ProjectNoteCard } from './project-note-card';
import { RichHeadingContent } from './rich-heading-content';

@Component({
  selector: 'text-image-section',
  imports: [
    InternalDivider,
    InternalColumns,
    NgTemplateOutlet,
    ProjectHeading,
    ProjectNoteCard,
    RichHeadingContent
  ],
  templateUrl: './text-image-section.html'
})
export class TextImageSection {
  readonly descriptionRich = input('', { alias: 'description-rich' });
  readonly title = input('');
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly headingStyle = input('', { alias: 'heading-style' });
  readonly description = input('');
  readonly body = input('');
  readonly bodyRich = input('', { alias: 'body-rich' });
  readonly bodyStyle = input('', { alias: 'body-style' });
  readonly bodyIsHeading = computed(() => ['h1', 'h2', 'h3'].includes(this.bodyStyle()));
  readonly imageSrc = input('', { alias: 'image-src' });
  readonly imageAlt = input('', { alias: 'image-alt' });
  readonly imagePosition = input('right', { alias: 'image-position' });
  readonly loading = input('lazy');
  readonly note = input('');
  readonly noteRich = input('', { alias: 'note-rich' });
  readonly noteStyle = input('', { alias: 'note-style' });
  readonly white = input(false, { transform: booleanAttribute });
  readonly hasBody = computed(() => !!this.body().trim());
  readonly hasMedia = computed(() => !!this.imageSrc() || !!this.note().trim());
}
