import { InternalDivider, InternalColumns } from './internal-divider';
import { RichHeadingContent } from './rich-heading-content';
import { ProjectHeading } from './project-heading';
import { Component, input } from '@angular/core';
import { ProjectNoteCard } from './project-note-card';
@Component({
  selector: 'project-structure-showcase',
  imports: [InternalDivider, InternalColumns, RichHeadingContent, ProjectNoteCard, ProjectHeading],
  templateUrl: './project-structure-showcase.html'
})
export class ProjectStructureShowcase {
  readonly descriptionRich = input('', { alias: 'description-rich' });
  readonly headingStyle = input('', { alias: 'heading-style' });
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly titleSecondLineRich = input('', { alias: 'title-second-line-rich' });
  readonly title = input('', { alias: 'title' });
  readonly titleSecondLine = input('', { alias: 'title-second-line' });
  readonly description = input('', { alias: 'description' });
  readonly imageSrc = input('', { alias: 'image-src' });
  readonly imageAlt = input('', { alias: 'image-alt' });
  readonly loading = input('lazy', { alias: 'loading' });
  readonly firstNoteRich = input('', { alias: 'first-note-rich' });
  readonly firstNoteStyle = input('', { alias: 'first-note-style' });
  readonly secondNoteRich = input('', { alias: 'second-note-rich' });
  readonly secondNoteStyle = input('', { alias: 'second-note-style' });
  readonly firstNote = input('', { alias: 'first-note' });
  readonly secondNote = input('', { alias: 'second-note' });
}
