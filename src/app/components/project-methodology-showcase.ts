import { InternalDivider, InternalColumns } from './internal-divider';
import { RichHeadingContent } from './rich-heading-content';
import { ProjectHeading } from './project-heading';
import { Component, input } from '@angular/core';
import { ProjectNoteCard } from './project-note-card';
@Component({
  selector: 'project-methodology-showcase',
  imports: [InternalDivider, InternalColumns, RichHeadingContent, ProjectNoteCard, ProjectHeading],
  templateUrl: './project-methodology-showcase.html'
})
export class ProjectMethodologyShowcase {
  readonly descriptionRich = input('', { alias: 'description-rich' });
  readonly noteRich = input('', { alias: 'note-rich' });
  readonly noteStyle = input('', { alias: 'note-style' });
  readonly headingStyle = input('', { alias: 'heading-style' });
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly titleSecondLineRich = input('', { alias: 'title-second-line-rich' });
  readonly title = input('', { alias: 'title' });
  readonly titleSecondLine = input('', { alias: 'title-second-line' });
  readonly description = input('', { alias: 'description' });
  readonly imageSrc = input('', { alias: 'image-src' });
  readonly imageAlt = input('', { alias: 'image-alt' });
  readonly loading = input('lazy', { alias: 'loading' });
  readonly note = input('', { alias: 'note' });
}
