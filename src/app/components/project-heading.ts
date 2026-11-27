import { RichHeadingContent } from './rich-heading-content';
import { Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

type HeadingLevel = 'h1' | 'h2' | 'h3';

@Component({
  selector: 'project-heading',
  imports: [NgTemplateOutlet, RichHeadingContent],
  templateUrl: './project-heading.html',
  styles: ':host { display: contents; }'
})
export class ProjectHeading {
  readonly title = input('');
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly secondLineRich = input('', { alias: 'second-line-rich' });
  readonly secondLine = input('', { alias: 'second-line' });
  readonly level = input('');
  readonly defaultLevel = input<HeadingLevel>('h2', { alias: 'default-level' });
  readonly headingId = input('', { alias: 'heading-id' });
  readonly headingClass = input('', { alias: 'heading-class' });
  readonly selectedLevel = computed(() => {
    const level = this.level();
    return level === 'h1' || level === 'h2' || level === 'h3' ? level : null;
  });
  readonly tag = computed(() => this.selectedLevel() || this.defaultLevel());
  readonly classes = computed(() =>
    [
      'content-heading',
      this.headingClass(),
      this.level() === 'text-15' ? 'content-text--15' : '',
      this.level() === 'text-18-medium' ? 'content-text--18-medium' : '',
      this.level() === 'text-18-regular' ? 'content-text--18-regular' : '',
      this.level() === 'text-24' ? 'content-text--24' : '',
      this.selectedLevel() ? 'content-heading--' + this.selectedLevel() : ''
    ]
      .filter(Boolean)
      .join(' ')
  );
}
