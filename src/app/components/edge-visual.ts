import { InternalColumns, InternalDivider } from './internal-divider';
import { ProjectNoteCard } from './project-note-card';
import { Component, input, booleanAttribute } from '@angular/core';
@Component({
  selector: 'edge-visual',
  imports: [InternalColumns, InternalDivider, ProjectNoteCard],
  templateUrl: './edge-visual.html'
})
export class EdgeVisual {
  readonly noteRich = input('', { alias: 'note-rich' });
  readonly noteStyle = input('', { alias: 'note-style' });
  readonly note = input('');
  readonly noteLayout = input('vertical', { alias: 'note-layout' });
  readonly imageSrc = input('', { alias: 'image-src' });
  readonly imageAlt = input('', { alias: 'image-alt' });
  readonly loading = input('lazy', { alias: 'loading' });
  readonly white = input(false, { transform: booleanAttribute });
}
