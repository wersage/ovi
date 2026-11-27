import { InternalDivider, InternalColumns } from './internal-divider';
import { RichHeadingContent } from './rich-heading-content';
import { ProjectHeading } from './project-heading';
import { Component, input, ViewEncapsulation } from '@angular/core';
@Component({
  selector: 'project-brief',
  imports: [InternalDivider, InternalColumns, RichHeadingContent, ProjectHeading],
  templateUrl: './project-brief.html',
  styleUrl: './project-brief.css',
  encapsulation: ViewEncapsulation.None
})
export class ProjectBrief {
  readonly goalRich = input('', { alias: 'goal-rich' });
  readonly taskRich = input('', { alias: 'task-rich' });
  readonly goalHeadingStyle = input('', { alias: 'goal-heading-style' });
  readonly taskHeadingStyle = input('', { alias: 'task-heading-style' });
  readonly goalTitleRich = input('', { alias: 'goal-title-rich' });
  readonly taskTitleRich = input('', { alias: 'task-title-rich' });
  readonly goalTitle = input('', { alias: 'goal-title' });
  readonly goal = input('', { alias: 'goal' });
  readonly taskTitle = input('', { alias: 'task-title' });
  readonly task = input('', { alias: 'task' });
  // Two columns side by side, or the goal above the task.
  readonly layout = input('horizontal', { alias: 'brief-layout' });
}
