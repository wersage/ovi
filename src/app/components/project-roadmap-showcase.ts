import { InternalDivider } from './internal-divider';
import { ProjectHeading } from './project-heading';
import { Component, input } from '@angular/core';
import { ProjectNoteCard } from './project-note-card';
@Component({
  selector: 'project-roadmap-showcase',
  imports: [InternalDivider, ProjectNoteCard, ProjectHeading],
  templateUrl: './project-roadmap-showcase.html'
})
export class ProjectRoadmapShowcase {
  readonly noteRich = input('', { alias: 'note-rich' });
  readonly noteStyle = input('', { alias: 'note-style' });
  readonly headingStyle = input('', { alias: 'heading-style' });
  readonly headingId = input('project-roadmap-showcase-title', { alias: 'heading-id' });
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly title = input('', { alias: 'title' });
  readonly imageSrc = input('', { alias: 'image-src' });
  readonly imageAlt = input('', { alias: 'image-alt' });
  readonly loading = input('lazy', { alias: 'loading' });
  readonly note = input('', { alias: 'note' });
}
