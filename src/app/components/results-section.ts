import { InternalDivider, InternalColumns } from './internal-divider';
import { RichHeadingContent } from './rich-heading-content';
import { ProjectHeading } from './project-heading';
import { Component, input, computed } from '@angular/core';
import { readResultItems } from '../result-items';
@Component({
  selector: 'results-section',
  imports: [InternalDivider, InternalColumns, RichHeadingContent, ProjectHeading],
  templateUrl: './results-section.html'
})
export class ResultsSection {
  readonly headingStyle = input('', { alias: 'heading-style' });
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly title = input('', { alias: 'title' });
  readonly fields = input<Record<string, string>>({});
  readonly items = computed(() => readResultItems(this.fields()).filter(item => item.text.trim()));
  readonly description = computed(() =>
    this.fields()['description-enabled'] === 'true' ? this.fields()['description'] || '' : ''
  );
}
