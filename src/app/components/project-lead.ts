import { InternalColumns, InternalDivider } from './internal-divider';
import { RichHeadingContent } from './rich-heading-content';
import { Component, input } from '@angular/core';
@Component({
  selector: 'project-lead',
  imports: [InternalColumns, InternalDivider, RichHeadingContent],
  templateUrl: './project-lead.html'
})
export class ProjectLead {
  readonly firstRich = input('', { alias: 'first-rich' });
  readonly secondRich = input('', { alias: 'second-rich' });
  readonly first = input('', { alias: 'first' });
  readonly second = input('', { alias: 'second' });
  readonly textLayout = input('vertical', { alias: 'text-layout' });
}
