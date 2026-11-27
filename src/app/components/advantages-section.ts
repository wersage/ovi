import { Component, computed, input } from '@angular/core';
import { InternalDivider } from './internal-divider';
import { ProjectHeading } from './project-heading';
import { RichHeadingContent } from './rich-heading-content';
import { readResultItems } from '../result-items';

// "Преимущества": cards with an icon and a text, several in a row. The cards are item-N, like the results.
@Component({
  selector: 'advantages-section',
  imports: [InternalDivider, ProjectHeading, RichHeadingContent],
  templateUrl: './advantages-section.html'
})
export class AdvantagesSection {
  readonly headingStyle = input('', { alias: 'heading-style' });
  readonly titleRich = input('', { alias: 'title-rich' });
  readonly title = input('', { alias: 'title' });
  readonly fields = input<Record<string, string>>({});
  readonly items = computed(() =>
    readResultItems(this.fields()).filter(item => item.text.trim() || item.icon)
  );
  readonly columns = computed(() => {
    const value = Number(this.fields()['columns-count']);
    return value === 2 || value === 4 ? value : 3;
  });
}
